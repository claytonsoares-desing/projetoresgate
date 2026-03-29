const app = require("./src/app");

const PORT = process.env.PORT || 3000;
const HOST = "0.0.0.0";

app.listen(PORT, HOST, () => {
  console.log(`[RESGATE] Servidor rodando em http://${HOST}:${PORT}`);
});