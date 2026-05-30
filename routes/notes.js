const express = require("express");
const router  = express.Router();

const { pool }    = require("../config/db");
const { protect } = require("../middleware/auth");
const { validateNote } = require("../middleware/validate");

// all routes require valid JWT
router.use(protect);

// ─── GET /api/notes ───────────────────────────────────────────────────────────
// Optional query: ?search=keyword
router.get("/", async (req, res) => {
  try {
    const userId = req.user.id;
    const search = req.query.search ? req.query.search.trim() : "";

    let query  = "SELECT id, title, encrypted_content, preview, created_at, updated_at FROM notes WHERE user_id = ?";
    let params = [userId];

    if (search) {
      query  += " AND title LIKE ?";
      params.push(`%${search}%`);
    }

    query += " ORDER BY updated_at DESC";

    const [rows] = await pool.execute(query, params);

    return res.json({
      success: true,
      data: { notes: rows, total: rows.length },
    });
  } catch (err) {
    console.error("Get notes error:", err);
    res.status(500).json({ success: false, message: "Failed to fetch notes." });
  }
});

// ─── POST /api/notes ──────────────────────────────────────────────────────────
router.post("/", validateNote, async (req, res) => {
  try {
    const { title, encryptedContent, preview } = req.body;

    const [result] = await pool.execute(
      "INSERT INTO notes (user_id, title, encrypted_content, preview) VALUES (?, ?, ?, ?)",
      [req.user.id, title, encryptedContent, preview || ""]
    );

    const [rows] = await pool.execute(
      "SELECT id, title, encrypted_content, preview, created_at, updated_at FROM notes WHERE id = ?",
      [result.insertId]
    );

    return res.status(201).json({
      success: true,
      message: "Note created successfully.",
      data: { note: rows[0] },
    });
  } catch (err) {
    console.error("Create note error:", err);
    res.status(500).json({ success: false, message: "Failed to create note." });
  }
});

// ─── GET /api/notes/:id ───────────────────────────────────────────────────────
router.get("/:id", async (req, res) => {
  try {
    const [rows] = await pool.execute(
      "SELECT id, title, encrypted_content, preview, created_at, updated_at FROM notes WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );

    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: "Note not found." });
    }

    res.json({ success: true, data: { note: rows[0] } });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to fetch note." });
  }
});

// ─── PUT /api/notes/:id ───────────────────────────────────────────────────────
router.put("/:id", validateNote, async (req, res) => {
  try {
    const { title, encryptedContent, preview } = req.body;

    const [check] = await pool.execute(
      "SELECT id FROM notes WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );
    if (check.length === 0) {
      return res.status(404).json({ success: false, message: "Note not found." });
    }

    await pool.execute(
      "UPDATE notes SET title = ?, encrypted_content = ?, preview = ? WHERE id = ? AND user_id = ?",
      [title, encryptedContent, preview || "", req.params.id, req.user.id]
    );

    const [rows] = await pool.execute(
      "SELECT id, title, encrypted_content, preview, created_at, updated_at FROM notes WHERE id = ?",
      [req.params.id]
    );

    return res.json({
      success: true,
      message: "Note updated successfully.",
      data: { note: rows[0] },
    });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to update note." });
  }
});

// ─── DELETE /api/notes/:id ────────────────────────────────────────────────────
router.delete("/:id", async (req, res) => {
  try {
    const [check] = await pool.execute(
      "SELECT id FROM notes WHERE id = ? AND user_id = ?",
      [req.params.id, req.user.id]
    );
    if (check.length === 0) {
      return res.status(404).json({ success: false, message: "Note not found." });
    }

    await pool.execute("DELETE FROM notes WHERE id = ? AND user_id = ?", [
      req.params.id,
      req.user.id,
    ]);

    res.json({ success: true, message: "Note deleted successfully." });
  } catch (err) {
    res.status(500).json({ success: false, message: "Failed to delete note." });
  }
});

module.exports = router;
