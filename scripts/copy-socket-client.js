const fs = require("fs");
const path = require("path");
const packageRoot = path.resolve(path.dirname(require.resolve("socket.io-client")), "../..");
const source = path.join(packageRoot, "dist", "socket.io.min.js");
if (!fs.existsSync(source)) {
  throw new Error(`Arquivo do cliente Socket.IO não encontrado: ${source}`);
}
const targetDir = path.join(__dirname, "..", "public", "vendor");
fs.mkdirSync(targetDir, { recursive: true });
fs.copyFileSync(source, path.join(targetDir, "socket.io.min.js"));
console.log("Socket.IO client copiado para public/vendor.");
