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

function verifyToken(req, res, next) {
  const token = req.headers.authorization?.split(" ")[1];
  if (!token) return res.status(401).json({ error: "No token" });
  jwt.verify(token, SECRET, (err, decoded) => {
    if (err) return res.status(401).json({ error: "Invalid token" });
    req.userId = decoded.userId;
    next();
  });
}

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

app.post("/report", verifyToken, (req, res) => {
  const { imei, location, description } = req.body;
  db.query(
    'UPDATE devices SET status = "stolen" WHERE imei = ? AND user_id = ?',
    [imei, req.userId],
    (err) => {
      if (err) return res.status(400).json({ error: err.message });
      db.query(
        "INSERT INTO reports (imei, location, description, user_id) VALUES (?, ?, ?, ?)",
        [imei, location, description, req.userId],
        (err) => {
          if (err) return res.status(400).json({ error: err.message });
          res.json({ message: "Reported" });
        }
      );
    }
  );
});

app.post("/update-tx", verifyToken, (req, res) => {
  const { imei, txHash } = req.body;
  db.query(
    "UPDATE reports SET tx_hash = ? WHERE imei = ? AND user_id = ?",
    [txHash, imei, req.userId],
    (err) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ message: "Transaction updated" });
    }
  );
});

app.post("/geofence", verifyToken, (req, res) => {
  const { imei, radius, lat, lng } = req.body;
  db.query(
    "INSERT INTO geofences (imei, user_id, radius, lat, lng) VALUES (?, ?, ?, ?, ?)",
    [imei, req.userId, radius, lat, lng],
    (err) => {
      if (err) return res.status(400).json({ error: err.message });
      setTimeout(() => {
        const newLat = lat + 0.01;
        const distance = getDistance(lat, lng, newLat, lng);
        if (distance > radius) {
          io.to(req.userId).emit("geofence-breach", {
            imei,
            lat: newLat,
            lng,
            radius,
          });
        }
      }, 10000);
      res.json({ message: "Geofence set" });
    }
  );
});

app.get("/stats", verifyToken, (req, res) => {
  db.query(
    'SELECT COUNT(*) as active FROM devices WHERE status = "active" AND user_id = ?',
    [req.userId],
    (err, active) => {
      db.query(
        'SELECT COUNT(*) as stolen FROM devices WHERE status = "stolen" AND user_id = ?',
        [req.userId],
        (err, stolen) => {
          db.query(
            "SELECT COUNT(*) as reported FROM reports WHERE user_id = ?",
            [req.userId],
            (err, reported) => {
              db.query(
                "SELECT MONTH(report_date) as month, COUNT(*) as count FROM reports WHERE user_id = ? GROUP BY MONTH(report_date)",
                [req.userId],
                (err, monthly) => {
                  const monthlyData = Array(6).fill(0);
                  monthly.forEach(
                    (row) => (monthlyData[row.month - 1] = row.count)
                  );
                  res.json({
                    active: active[0].active,
                    stolen: stolen[0].stolen,
                    reported: reported[0].reported,
                    monthly: monthlyData,
                  });
                }
              );
            }
          );
        }
      );
    }
  );
});

app.get("/profile", verifyToken, (req, res) => {
  db.query(
    "SELECT email, notification_pref FROM users WHERE user_id = ?",
    [req.userId],
    (err, results) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({
        email: results[0].email,
        notificationPref: results[0].notification_pref,
      });
    }
  );
});

app.put("/profile", verifyToken, (req, res) => {
  const { notificationPref } = req.body;
  db.query(
    "UPDATE users SET notification_pref = ? WHERE user_id = ?",
    [notificationPref, req.userId],
    (err) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json({ message: "Profile updated" });
    }
  );
});

app.get("/tx-history", verifyToken, (req, res) => {
  db.query(
    "SELECT imei, tx_hash, report_date as date FROM reports WHERE user_id = ? AND tx_hash IS NOT NULL",
    [req.userId],
    (err, results) => {
      if (err) return res.status(400).json({ error: err.message });
      res.json(results);
    }
  );
});

io.on("connection", (socket) => {
  socket.on("join", (userId) => socket.join(userId));
  socket.on("theft-reported", (data) => io.to(data.userId).emit("alert", data));
});

function getDistance(lat1, lon1, lat2, lon2) {
  const R = 6371e3;
  const φ1 = (lat1 * Math.PI) / 180;
  const φ2 = (lat2 * Math.PI) / 180;
  const Δφ = ((lat2 - lat1) * Math.PI) / 180;
  const Δλ = ((lon2 - lon1) * Math.PI) / 180;
  const a =
    Math.sin(Δφ / 2) * Math.sin(Δφ / 2) +
    Math.cos(φ1) * Math.cos(φ2) * Math.sin(Δλ / 2) * Math.sin(Δλ / 2);
  const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
  return R * c;
}

server.listen(3000, () => console.log("Server running on 3000"));
