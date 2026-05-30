const express = require("express");
const router = express.Router();
const bcrypt = require("bcryptjs");
const jwt = require("jsonwebtoken");

const { pool } = require("../config/db");
const { protect } = require("../middleware/auth");
const { validateRegister, validateLogin } = require("../middleware/validate");

//helper function
const generateTokens = (userId) => {
  const accessToken = jwt.sign({ id: userId }, process.env.JWT_SECRET, {
    expiresIn: process.env.JWT_EXPIRES_IN || "15m",
  });
  const refreshToken = jwt.sign(
    { id: userId },
    process.env.JWT_REFRESH_SECRET,
    { expiresIn: process.env.JWT_REFRESH_EXPIRES_IN || "7d" },
  );
  return { accessToken, refreshToken };
};

// POST /api/auth/register
router.post("/register", validateRegister, async (req, res) => {
  try {
    const { name, email, password } = req.body;

    // check duplicate email
    const [existing] = await pool.execute(
      "SELECT id FROM users WHERE email = ?",
      [email],
    );
    if (existing.length > 0) {
      return res.status(409).json({
        success: false,
        message: "An account with this email already exists.",
      });
    }

    const hashed = await bcrypt.hash(password, 12);

    const [result] = await pool.execute(
      "INSERT INTO users (name, email, password) VALUES (?, ?, ?)",
      [name, email, hashed],
    );
    const userId = result.insertId;

    const { accessToken, refreshToken } = generateTokens(userId);

    await pool.execute("UPDATE users SET refresh_token = ? WHERE id = ?", [
      refreshToken,
      userId,
    ]);

    const [userRows] = await pool.execute(
      "SELECT id, name, email, created_at FROM users WHERE id = ?",
      [userId],
    );

    return res.status(201).json({
      success: true,
      message: "Account created successfully.",
      data: { user: userRows[0], accessToken, refreshToken },
    });
  } catch (err) {
    console.error("Register error:", err);
    res
      .status(500)
      .json({ success: false, message: "Server error during registration." });
  }
});

// POST /api/auth/login
router.post("/login", validateLogin, async (req, res) => {
  try {
    const { email, password } = req.body;

    const [rows] = await pool.execute(
      "SELECT id, name, email, password, created_at FROM users WHERE email = ?",
      [email],
    );
    if (rows.length === 0) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password." });
    }

    const user = rows[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res
        .status(401)
        .json({ success: false, message: "Invalid email or password." });
    }

    const { accessToken, refreshToken } = generateTokens(user.id);

    await pool.execute("UPDATE users SET refresh_token = ? WHERE id = ?", [
      refreshToken,
      user.id,
    ]);

    const { password: _pw, ...safeUser } = user;

    return res.json({
      success: true,
      message: "Login successful.",
      data: { user: safeUser, accessToken, refreshToken },
    });
  } catch (err) {
    console.error("Login error:", err);
    res
      .status(500)
      .json({ success: false, message: "Server error during login." });
  }
});

//POST /api/auth/refresh
router.post("/refresh", async (req, res) => {
  try {
    const { refreshToken } = req.body;
    if (!refreshToken) {
      return res
        .status(401)
        .json({ success: false, message: "Refresh token required." });
    }

    let decoded;
    try {
      decoded = jwt.verify(refreshToken, process.env.JWT_REFRESH_SECRET);
    } catch {
      return res
        .status(401)
        .json({ success: false, message: "Invalid or expired refresh token." });
    }

    const [rows] = await pool.execute(
      "SELECT id, refresh_token FROM users WHERE id = ?",
      [decoded.id],
    );
    if (rows.length === 0 || rows[0].refresh_token !== refreshToken) {
      return res
        .status(401)
        .json({ success: false, message: "Refresh token is no longer valid." });
    }

    const { accessToken, refreshToken: newRefreshToken } = generateTokens(
      decoded.id,
    );

    await pool.execute("UPDATE users SET refresh_token = ? WHERE id = ?", [
      newRefreshToken,
      decoded.id,
    ]);

    return res.json({
      success: true,
      data: { accessToken, refreshToken: newRefreshToken },
    });
  } catch (err) {
    console.error("Refresh error:", err);
    res.status(500).json({ success: false, message: "Server error." });
  }
});

//POST /api/auth/logout
router.post("/logout", protect, async (req, res) => {
  try {
    await pool.execute("UPDATE users SET refresh_token = NULL WHERE id = ?", [
      req.user.id,
    ]);
    res.json({ success: true, message: "Logged out successfully." });
  } catch (err) {
    res.status(500).json({ success: false, message: "Server error." });
  }
});

//GET /api/auth/me
router.get("/me", protect, (req, res) => {
  res.json({ success: true, data: { user: req.user } });
});

module.exports = router;
