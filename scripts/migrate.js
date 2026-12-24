const fs = require("fs");
const path = require("path");

const rootEnv = path.join(__dirname, "../.env");
const legacyEnv = path.join(__dirname, "../backend/.env");
require("dotenv").config({ path: fs.existsSync(rootEnv) ? rootEnv : legacyEnv });

const { Client } = require("pg");

async function run() {
    const connectionString = process.env.DATABASE_URL || process.env.SUPABASE_DB_URL;
    if (!connectionString) {
        console.error("Missing DATABASE_URL (or SUPABASE_DB_URL) in environment variables.");
        process.exit(1);
    }

    const client = new Client({
        connectionString,
        ssl: { rejectUnauthorized: false }
    });

    await client.connect();
    console.log("Connected to Supabase PostgreSQL");

    const files = ["schema.sql", "functions.sql", "policies.sql", "seed.sql", "migrations/001_showroom_3d_enhancements.sql"];
    for (const file of files) {
        const sqlPath = path.join(__dirname, "../database", file);
        const sql = fs.readFileSync(sqlPath, "utf8");
        console.log(`Executing ${file}...`);
        await client.query(sql);
        console.log(`Completed ${file}`);
    }

    const res = await client.query(`
        SELECT table_name
        FROM information_schema.tables
        WHERE table_schema = 'public'
        ORDER BY table_name;
    `);
    console.log("Public tables:", res.rows.map((r) => r.table_name).join(", "));

    await client.end();
}

run().catch((err) => {
    console.error("Migration failed:", err.message);
    process.exit(1);
});
