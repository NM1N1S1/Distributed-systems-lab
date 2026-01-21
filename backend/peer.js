const express = require("express");
const multer = require("multer");
const net = require("net");
const fs = require("fs");
const path = require("path");
const http = require("http");

const app = express();

/* ---------- CONFIG ---------- */
const UI_PORT = Number(process.argv[2]) || 5000;
const FILE_PORT = UI_PORT + 1000;

/* ---------- KNOWN PEERS ---------- */
const KNOWN_PEERS = [
  { port: 5000 },
  { port: 7000 }
];

/* ---------- ROLL NUMBER (SET FROM FRONTEND) ---------- */
let ROLL_NO = "";

/* ---------- ENSURE uploads ---------- */
const uploadDir = path.join(__dirname, "..", "uploads");
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir);

const upload = multer({ dest: uploadDir });

/* ---------- IN-MEMORY FILES ---------- */
// filename -> { path, roll }
const sharedFiles = {};

app.use(express.static("public"));
app.use(express.json());

/* ---------- SET ROLL (FROM FRONTEND) ---------- */
app.post("/set-roll", (req, res) => {
  const { roll } = req.body;

  if (!roll || !/^CH\.SC\.U4CSE23\d{3}$/.test(roll)) {
    return res.status(400).json({ error: "Invalid roll number" });
  }

  ROLL_NO = roll;
  console.log(`Roll number set: ${ROLL_NO}`);
  res.json({ message: "Roll number saved" });
});

/* ---------- PEER INFO ---------- */
app.get("/peer-info", (req, res) => {
  res.json({ roll: ROLL_NO, port: UI_PORT });
});

/* ---------- UPLOAD ---------- */
app.post("/upload", upload.single("file"), (req, res) => {
  if (!ROLL_NO) return res.status(403).send("Roll not set");

  sharedFiles[req.file.originalname] = {
    path: req.file.path,
    roll: ROLL_NO
  };

  res.json({ message: "Upload successful" });
});

/* ---------- LOCAL INDEX ---------- */
app.get("/index", (req, res) => {
  const files = Object.keys(sharedFiles).map(name => ({
    name,
    roll: sharedFiles[name].roll,
    peerPort: UI_PORT
  }));
  res.json(files);
});

/* ---------- GLOBAL INDEX ---------- */
function fetchIndex(port) {
  return new Promise(resolve => {
    http
      .get(`http://localhost:${port}/index`, r => {
        let data = "";
        r.on("data", c => (data += c));
        r.on("end", () => resolve(JSON.parse(data)));
      })
      .on("error", () => resolve([]));
  });
}

app.get("/global-files", async (req, res) => {
  let all = [];
  for (const p of KNOWN_PEERS) {
    const files = await fetchIndex(p.port);
    all.push(...files);
  }
  res.json(all);
});

/* ---------- OWNER ONLY DELETE ---------- */
app.delete("/delete/:file", (req, res) => {
  const file = sharedFiles[req.params.file];
  if (!file) return res.status(404).send("Not found");

  if (file.roll !== ROLL_NO)
    return res.status(403).send("Only owner can delete");

  fs.unlinkSync(file.path);
  delete sharedFiles[req.params.file];
  res.send("Deleted");
});

/* ---------- PEER DOWNLOAD ---------- */
app.get("/peer-download/:port/:file", (req, res) => {
  const client = new net.Socket();
  const chunks = [];

  client.connect(
    Number(req.params.port) + 1000,
    "localhost",
    () => client.write(req.params.file)
  );

  client.on("data", d => chunks.push(d));
  client.on("end", () => {
    res.setHeader(
      "Content-Disposition",
      `attachment; filename=${req.params.file}`
    );
    res.send(Buffer.concat(chunks));
  });
});

/* ---------- UI SERVER ---------- */
app.listen(UI_PORT, () => {
  console.log(`UI running on http://localhost:${UI_PORT}`);
});

/* ---------- FILE SERVER ---------- */
net.createServer(socket => {
  socket.on("data", fileName => {
    const file = sharedFiles[fileName.toString()];
    if (!file) return socket.end();
    fs.createReadStream(file.path).pipe(socket);
  });
}).listen(FILE_PORT);
