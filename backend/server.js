const path = require("path");
require("dotenv").config({ path: path.join(__dirname, ".env") });

const app = require("./app");
const supabase = require("./config/supabase");

const PORT = process.env.PORT || 5000;

app.listen(PORT, () => {
    console.log("========================================");
    console.log("🚀 LAVISH Customized Elevator Solutions");
    console.log(`🌐 Server Running : http://localhost:${PORT}`);
    console.log(`📦 Environment    : ${process.env.NODE_ENV || "development"}`);
    console.log(`🔗 Supabase       : ${supabase.isConfigured() ? "Configured" : "Pending SUPABASE_URL in backend/.env"}`);
    console.log("========================================");
});
