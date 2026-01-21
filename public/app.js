const fileList = document.getElementById("fileList");
const peerInfo = document.getElementById("peerInfo");
const form = document.getElementById("uploadForm");
const searchBox = document.getElementById("searchBox");

let myRoll = "";
let allFiles = [];

/* ---------- Roll Login ---------- */
async function submitRoll() {
  const roll = document.getElementById("rollInput").value.trim();
  const error = document.getElementById("rollError");

  const res = await fetch("/set-roll", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ roll })
  });

  if (!res.ok) {
    error.innerText = "Invalid roll number format";
    return;
  }

  myRoll = roll;
  document.getElementById("rollModal").style.display = "none";
  loadPeerInfo();
  loadFiles();
}

/* ---------- Peer Info ---------- */
async function loadPeerInfo() {
  const res = await fetch("/peer-info");
  const data = await res.json();
  peerInfo.innerText = `Roll No: ${data.roll} | Port: ${data.port}`;
}

/* ---------- Upload ---------- */
form.addEventListener("submit", async e => {
  e.preventDefault();
  const data = new FormData(form);
  await fetch("/upload", { method: "POST", body: data });
  form.reset();
  loadFiles();
});

/* ---------- Load Files ---------- */
async function loadFiles() {
  const res = await fetch("/global-files");
  allFiles = await res.json();
  renderFiles(allFiles);
}

/* ---------- Render Files ---------- */
function renderFiles(files) {
  fileList.innerHTML = "";

  files.forEach(f => {
    const isOwner = f.roll === myRoll;
    const badge = isOwner
      ? `<span class="badge local">Your File</span>`
      : `<span class="badge remote">Remote</span>`;

    const deleteBtn = isOwner
      ? `<button onclick="deleteFile('${f.name}', ${f.peerPort})">Delete</button>`
      : "";

    const row = document.createElement("tr");
    row.innerHTML = `
      <td>${f.name}</td>
      <td>${f.roll}</td>
      <td>${badge}</td>
      <td class="actions">
        <a href="/peer-download/${f.peerPort}/${f.name}">Download</a>
        ${deleteBtn}
      </td>
    `;
    fileList.appendChild(row);
  });
}

/* ---------- Delete ---------- */
async function deleteFile(name, ownerPort) {
  const res = await fetch(
    `http://localhost:${ownerPort}/delete/${name}`,
    { method: "DELETE" }
  );

  if (!res.ok) {
    alert("Only owner can delete this file");
    return;
  }

  alert("File deleted");
  loadFiles();
}

/* ---------- Search ---------- */
searchBox.addEventListener("input", () => {
  const q = searchBox.value.toLowerCase();
  const filtered = allFiles.filter(f =>
    f.name.toLowerCase().includes(q)
  );
  renderFiles(filtered);
});

/* ---------- Auto Refresh ---------- */
setInterval(loadFiles, 3000);
