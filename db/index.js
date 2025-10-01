import sqlite3 from "sqlite3";
import path from "path";
import { fileURLToPath } from "url";
import dotenv from "dotenv";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

//  Use the correct DB file name
const dbPath = path.join(__dirname, "users.db"); // must match the file you edited
export const db = new sqlite3.Database(dbPath, (err) => {
  if (err) console.error("Failed to connect to DB:", err);
  else console.log("Connected to SQLite DB:", dbPath);
});

// Helper function to find user by email
export const findUserByEmail = (email) => {
  return new Promise((resolve, reject) => {
    console.log(`Checking if email ${email} exists in DB...`); // Debugging line
    db.get("SELECT * FROM users WHERE email = ?", [email], (err, row) => {
      if (err) reject(err);
      else resolve(row);
    });
  });
};

// Optional helper to list all users
export const getAllUsers = () => {
  return new Promise((resolve, reject) => {
    db.all("SELECT * FROM users", [], (err, rows) => {
      if (err) reject(err);
      else resolve(rows);
    });
  });
};

export async function insertNewUser(email, name, provider) {
  return new Promise((resolve, reject) => {
    console.log("Inserting new user:", email, name, provider); // Debugging line
    const stmt = `INSERT INTO users (email, name, provider, verified) VALUES (?, ?, ?, 1)`;

    db.run(stmt, [email, name, provider], (err) => {
      if (err) {
        console.error("Error inserting user:", err); // Debugging line
        reject(err);
      } else {
        console.log("User inserted successfully"); // Debugging line
        resolve();
      }
    });
  });
}

export async function updateUserVerified(id) {
  return new Promise((resolve, reject) => {
    db.run(`UPDATE users SET verified = 1 WHERE id = ?`, [id], (err) => {
      if (err) reject(err);
      else resolve();
    });
  });
}
