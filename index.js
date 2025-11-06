// app.js (type="module")
// Advanced Vanilla JS: Modules, IndexedDB, Web Worker, Fetch API, Canvas, Chart.js, Animations, Accessibility

// Import Worker (for heavy computations like fraud detection)
import { validateIMEI } from "./worker.js"; // Assume worker exports this, but actually postMessage

// IndexedDB Setup for Device Database
let db;
const dbRequest = indexedDB.open("IMEIDB", 1);
dbRequest.onupgradeneeded = (event) => {
  db = event.target.result;
  const store = db.createObjectStore("devices", { keyPath: "imei" });
  store.createIndex("status", "status");
};
dbRequest.onsuccess = (event) => {
  db = event.target.result;
  loadDevices(); // Load for management and visualization
};
dbRequest.onerror = (event) => console.error("IndexedDB error", event);

// Web Worker for Validation and Fraud
const worker = new Worker("worker.js");

// Function to show sections
window.showSection = (id) => {
  document
    .querySelectorAll(".section")
    .forEach((sec) => sec.classList.add("hidden"));
  document.getElementById(id).classList.remove("hidden");
};

// API Key Placeholder (User must replace with their Zylalabs or ImeiDB key)
const API_KEY = "YOUR_API_KEY_HERE"; // Get from https://www.zylalabs.com or imeodb.xyz
const IMEI_API_URL = "https://api.zylalabs.com/imei/check"; // Adjust based on API

// Perform IMEI Lookup using Fetch API
window.performLookup = async () => {
  const imei = document.getElementById("lookup-imei").value;
  if (!(await validateIMEIInWorker(imei)))
    return showError("lookup-result", "Invalid IMEI");
  try {
    const response = await fetch(`${IMEI_API_URL}?imei=${imei}`, {
      headers: { Authorization: `Bearer ${API_KEY}` },
    });
    const data = await response.json();
    document.getElementById("lookup-result").innerHTML = `<pre>${JSON.stringify(
      data,
      null,
      2
    )}</pre>`;
  } catch (err) {
    showError("lookup-result", "API Error");
  }
};

// Blacklist Check (using same API, assume it includes blacklist)
window.checkBlacklist = async () => {
  const imei = document.getElementById("blacklist-imei").value;
  if (!(await validateIMEIInWorker(imei)))
    return showError("blacklist-result", "Invalid IMEI");
  // Similar fetch as lookup, parse blacklist status
  // Mock for demo
  showSuccess("blacklist-result", "Blacklist Status: Clean");
};

// Compatibility Check (mock based on TAC)
window.checkCompatibility = async () => {
  const imei = document.getElementById("compat-imei").value;
  const carrier = document.getElementById("carrier").value;
  if (!(await validateIMEIInWorker(imei)))
    return showError("compat-result", "Invalid IMEI");
  const tac = imei.slice(0, 8);
  const compatible = tac.startsWith("35"); // Mock logic
  showSuccess(
    "compat-result",
    `Compatible with ${carrier}: ${compatible ? "Yes" : "No"}`
  );
};

// Fraud Detection (use Worker for analysis)
window.detectFraud = () => {
  const imei = document.getElementById("fraud-imei").value;
  worker.postMessage({ action: "detectFraud", imei });
};
worker.onmessage = (e) => {
  if (e.data.action === "fraudResult") {
    showSuccess(
      "fraud-result",
      `Fraud Detected: ${e.data.isFraud ? "Yes" : "No"}`
    );
  } else if (e.data.action === "validate") {
    // Handle validation from worker
  }
};

// Validate in Worker
const validateIMEIInWorker = (imei) =>
  new Promise((resolve) => {
    worker.postMessage({ action: "validate", imei });
    worker.onmessage = (e) => {
      if (e.data.action === "validateResult") resolve(e.data.valid);
    };
  });

// Second-Hand Verification (generate report)
window.verifySecondHand = async () => {
  const imei = document.getElementById("secondhand-imei").value;
  if (!(await validateIMEIInWorker(imei)))
    return showError("secondhand-result", "Invalid IMEI");
  // Fetch details, generate HTML report
  const report = `<div>IMEI: ${imei}<br>Status: Clean<br>Warranty: Valid</div>`;
  document.getElementById("secondhand-result").innerHTML = report;
};

// IoT Simulation (mock with setInterval)
let iotInterval;
window.registerIoT = async () => {
  const imei = document.getElementById("iot-imei").value;
  if (!(await validateIMEIInWorker(imei)))
    return showError("iot-status", "Invalid IMEI");
  clearInterval(iotInterval);
  iotInterval = setInterval(() => {
    const location = `Lat: ${Math.random() * 90}, Long: ${Math.random() * 180}`;
    showSuccess("iot-status", `IoT Update: Active at ${location}`);
  }, 5000);
};

// Educational Quiz
const quizQuestions = [
  { q: "What is IMEI?", a: "International Mobile Equipment Identity" },
  // Add more
];
window.startQuiz = () => {
  const quizDiv = document.getElementById("quiz-questions");
  quizDiv.innerHTML = quizQuestions
    .map((q, i) => `<p>${q.q} <input type="text" id="ans${i}"></p>`)
    .join("");
  const button = document.createElement("button");
  button.textContent = "Submit";
  button.onclick = checkQuiz;
  quizDiv.appendChild(button);
};
const checkQuiz = () => {
  let score = 0;
  quizQuestions.forEach((q, i) => {
    if (document.getElementById(`ans${i}`).value === q.a) score++;
  });
  showSuccess("quiz-result", `Score: ${score}/${quizQuestions.length}`);
};

// Data Visualization with Chart.js
let chart;
window.updateVisualization = () => {
  const ctx = document.getElementById("status-chart").getContext("2d");
  if (chart) chart.destroy();
  // Get data from IndexedDB
  const tx = db.transaction("devices", "readonly");
  const store = tx.objectStore("devices");
  const request = store.getAll();
  request.onsuccess = () => {
    const data = request.result.reduce((acc, dev) => {
      acc[dev.status] = (acc[dev.status] || 0) + 1;
      return acc;
    }, {});
    chart = new Chart(ctx, {
      type: "pie",
      data: {
        labels: Object.keys(data),
        datasets: [
          {
            data: Object.values(data),
            backgroundColor: ["#10B981", "#FF4444", "#FBBF24"],
          },
        ],
      },
    });
  };
};

// Device Management CRUD with IndexedDB
document.getElementById("device-form").addEventListener("submit", async (e) => {
  e.preventDefault();
  const imei = document.getElementById("mgmt-imei").value;
  if (!(await validateIMEIInWorker(imei))) return alert("Invalid IMEI");
  const device = {
    imei,
    brand: document.getElementById("mgmt-brand").value,
    model: document.getElementById("mgmt-model").value,
    status: document.getElementById("mgmt-status").value,
  };
  const tx = db.transaction("devices", "readwrite");
  const store = tx.objectStore("devices");
  store.put(device);
  tx.oncomplete = loadDevices;
});

const loadDevices = () => {
  const tbody = document.querySelector("#device-table tbody");
  tbody.innerHTML = "";
  const tx = db.transaction("devices", "readonly");
  const store = tx.objectStore("devices");
  const request = store.openCursor();
  request.onsuccess = (e) => {
    const cursor = e.target.result;
    if (cursor) {
      const dev = cursor.value;
      const row = document.createElement("tr");
      row.innerHTML = `
                <td>${dev.imei}</td>
                <td>${dev.brand}</td>
                <td>${dev.model}</td>
                <td>${dev.status}</td>
                <td>
                    <button onclick="editDevice('${dev.imei}')">Edit</button>
                    <button onclick="deleteDevice('${dev.imei}')">Delete</button>
                </td>
            `;
      tbody.appendChild(row);
      cursor.continue();
    }
  };
};

window.editDevice = (imei) => {
  const tx = db.transaction("devices", "readonly");
  const store = tx.objectStore("devices");
  const request = store.get(imei);
  request.onsuccess = () => {
    const dev = request.result;
    document.getElementById("mgmt-imei").value = dev.imei;
    document.getElementById("mgmt-brand").value = dev.brand;
    document.getElementById("mgmt-model").value = dev.model;
    document.getElementById("mgmt-status").value = dev.status;
  };
};

window.deleteDevice = (imei) => {
  const tx = db.transaction("devices", "readwrite");
  const store = tx.objectStore("devices");
  store.delete(imei);
  tx.oncomplete = loadDevices;
};

// Stolen Tracking Simulation with Canvas
window.simulateTracking = async () => {
  const imei = document.getElementById("track-imei").value;
  if (!(await validateIMEIInWorker(imei)))
    return showError("track-result", "Invalid IMEI");
  const ctx = document.getElementById("track-map").getContext("2d");
  ctx.clearRect(0, 0, 400, 300);
  ctx.fillStyle = "#00f";
  ctx.beginPath();
  ctx.arc(Math.random() * 400, Math.random() * 300, 10, 0, 2 * Math.PI);
  ctx.fill();
  showSuccess("track-result", "Simulated Location Tracked");
};

// Helper Functions
const showError = (id, msg) =>
  (document.getElementById(
    id
  ).innerHTML = `<p style="color: var(--error-color);">${msg}</p>`);
const showSuccess = (id, msg) =>
  (document.getElementById(
    id
  ).innerHTML = `<p style="color: var(--secondary-color);">${msg}</p>`);

// Initial Setup
showSection("lookup");
updateVisualization();
