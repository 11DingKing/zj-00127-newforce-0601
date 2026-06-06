require("dotenv").config();
const express = require("express");
const cors = require("cors");
const connectDB = require("./config/database");

const app = express();
const PORT = process.env.PORT || 3000;

connectDB();

app.use(cors());
app.use(express.json());

app.get("/api/health", (req, res) => {
  res.json({
    status: "ok",
    message: "经开区产业协同服务平台运行中",
    timestamp: new Date().toISOString(),
  });
});

app.use("/api/companies", require("./routes/companies"));
app.use("/api/company", require("./routes/companyRelations"));
app.use("/api/requirements", require("./routes/requirements"));
app.use("/api/intents", require("./routes/intents"));
app.use("/api/orders", require("./routes/orders"));
app.use("/api/analytics", require("./routes/analytics"));
app.use("/api/credits", require("./routes/credits"));
app.use("/api/risk", require("./routes/risk"));
app.use("/api/collaboration", require("./routes/collaboration"));

app.use((err, req, res, next) => {
  console.error(err.stack);
  res.status(500).json({
    message: "服务器内部错误",
    error: process.env.NODE_ENV === "development" ? err.message : undefined,
  });
});

app.use((req, res) => {
  res.status(404).json({ message: "API 端点不存在" });
});

app.listen(PORT, () => {
  console.log(`
  ╔══════════════════════════════════════════════════════════════╗
  ║           经开区产业协同服务平台                             ║
  ╠══════════════════════════════════════════════════════════════╣
  ║  服务已启动: http://localhost:${PORT}                         ║
  ║  健康检查:   http://localhost:${PORT}/api/health              ║
  ║  API 文档:   详见 API_DOCUMENTATION.md                       ║
  ╠══════════════════════════════════════════════════════════════╣
  ║  信用模块:   /api/credits                                    ║
  ║  风控模块:   /api/risk                                       ║
  ╚══════════════════════════════════════════════════════════════╝
  `);
});
