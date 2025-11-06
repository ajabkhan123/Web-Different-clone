const express = require("express");
const mysql = require("mysql2");
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");
const cors = require("cors");
const http = require("http");
const socketIo = require("socket.io");

const app = express();
const server = http.createServer(app);
const io = socketIo(server, { cors: { origin: "*" } });

app.use(cors());
app.use(express.json());

const db = mysql.createConnection({
  host: "localhost",
  user: "root",
  password: "",
  database: "imei_db",
});

db.connect((err) => {
  if (err) throw err;
  console.log("MySQL Connected");
});

const SECRET = "your_jwt_secret";

// Middleware to verify token
function verifyToken(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "No token" });
  jwt.verify(token, SECRET, (err, decoded) => {
    if (err) return res.status(401).json({ error: "Invalid token" });
    req.userId = decoded.userId;
    next();
  });
}

// Register
app.post("/register", async (req, res) => {
  const { email, password } = req.body;
  const hashed = await bcrypt.hash(password, 10);
  db.query(
    "INSERT INTO users (email, password) VALUES (?, ?)",
    [email, hashed],
    (err, result) => {
      if (err) return res.status(400).json({ error: err.message });
      const token = jwt.sign({ userId: result.insertId }, SECRET);
      res.json({ token, userId: result.insertId });
    }
  );
});

// Login
app.post("/login", (req, res) => {
  const { email, password } = req.body;
  db.query(
    "SELECT * FROM users WHERE email = ?",
    [email],
    async (err, results) => {
      if (
        err ||
        !results.length ||
        !(await bcrypt.compare(password, results[0].password))
      ) {
        return res.status(401).json({ error: "Invalid credentials" });
      }
      const token = jwt.sign({ userId: results[0].user_id }, SECRET);
      res.json({ token, userId: results[0].user_id });
    }
  );
});

// Add Device
app.post("/device", verifyToken, (req, res) => {
  const { imei, model } = req.body;
  db.query(
    "INSERT INTO devices (imei, device_model, user_id) VALUES (?, ?, ?)",
    [imei, model, req.userId],
    (err) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ message: "Device added" });
    }
  );
});

// Get Devices
app.get("/devices", verifyToken, (req, res) => {
  db.query(
    "SELECT * FROM devices WHERE user_id = ?",
    [req.userId],
    (err, results) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json(results);
    }
  );
});

// Report Theft
app.post("/report", verifyToken, (req, res) => {
  const { imei, location, description } = req.body;
  db.query(
    'UPDATE devices SET status = "stolen" WHERE imei = ? AND user_id = ?',
    [imei, req.userId],
    (err) => {
      if (err) return res.status(400).json({ error: err.message });
      db.query(
        "INSERT INTO reports (imei, location, description) VALUES (?, ?, ?)",
        [imei, location, description],
        (err) => {
          if (err) return res.status(400).json({ error: err.message });
          res.json({ message: "Reported" });
        }
      );
    }
  );
});

// Socket for Real-time
io.on("connection", (socket) => {
  socket.on("join", (userId) => socket.join(userId));
  socket.on("theft-reported", (data) => io.to(data.userId).emit("alert", data));
});

server.listen(3000, () => console.log("Server running on 3000"));
