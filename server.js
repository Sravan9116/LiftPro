const fs = require("fs");
const path = require("path");

const rootEnv = path.join(__dirname, ".env");
const legacyEnv = path.join(__dirname, "backend", ".env");
if (fs.existsSync(rootEnv)) {
    require("dotenv").config({ path: rootEnv });
} else if (fs.existsSync(legacyEnv)) {
    require("dotenv").config({ path: legacyEnv });
}

const app = require("./app");
const supabase = require("./config/supabase");
const { getPublicSiteUrl, isProductionRuntime } = require("./config/publicSite");

const PORT = process.env.PORT || 5000;

if (require.main === module) {
    app.listen(PORT, () => {
        const mode = isProductionRuntime() ? "production" : "development";
        const activeUrl = getPublicSiteUrl(null, { required: false }) || `port ${PORT}`;
        console.log("========================================");
        console.log("LAVISH Customized Elevator Solutions");
        console.log(`Server Running : ${activeUrl} (port ${PORT})`);
        console.log(`Environment    : ${mode}`);
        console.log(`Supabase       : ${supabase.isConfigured() ? "Configured" : "Pending environment variables"}`);
        console.log("========================================");
    });
}

module.exports = app;
