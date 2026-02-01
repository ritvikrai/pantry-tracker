const express = require('express');
const cors = require('cors');
const path = require('path');
const Database = require('better-sqlite3');

const app = express();
const PORT = process.env.PORT || 3000;

// Initialize SQLite database
const db = new Database('pantry.db');

// Create pantry table if it doesn't exist
db.exec(`
  CREATE TABLE IF NOT EXISTS pantry (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    barcode TEXT NOT NULL,
    name TEXT NOT NULL,
    brand TEXT,
    image_url TEXT,
    expiry_date TEXT NOT NULL,
    added_date TEXT NOT NULL,
    quantity INTEGER DEFAULT 1
  )
`);

// Middleware
app.use(cors());
app.use(express.json());
app.use(express.static(path.join(__dirname, 'public')));

// API Routes

// Get all pantry items
app.get('/api/pantry', (req, res) => {
  try {
    const items = db.prepare('SELECT * FROM pantry ORDER BY expiry_date ASC').all();
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Get expiring soon items (within 7 days)
app.get('/api/pantry/expiring-soon', (req, res) => {
  try {
    const today = new Date();
    const sevenDaysFromNow = new Date(today.getTime() + 7 * 24 * 60 * 60 * 1000);
    const todayStr = today.toISOString().split('T')[0];
    const futureStr = sevenDaysFromNow.toISOString().split('T')[0];
    
    const items = db.prepare(`
      SELECT * FROM pantry 
      WHERE expiry_date <= ? AND expiry_date >= ?
      ORDER BY expiry_date ASC
    `).all(futureStr, todayStr);
    
    res.json(items);
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Add item to pantry
app.post('/api/pantry', (req, res) => {
  try {
    const { barcode, name, brand, image_url, expiry_date, quantity } = req.body;
    const added_date = new Date().toISOString().split('T')[0];
    
    const stmt = db.prepare(`
      INSERT INTO pantry (barcode, name, brand, image_url, expiry_date, added_date, quantity)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    
    const result = stmt.run(barcode, name, brand || null, image_url || null, expiry_date, added_date, quantity || 1);
    
    res.json({ 
      success: true, 
      id: result.lastInsertRowid,
      message: 'Item added to pantry'
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Delete item from pantry
app.delete('/api/pantry/:id', (req, res) => {
  try {
    const { id } = req.params;
    db.prepare('DELETE FROM pantry WHERE id = ?').run(id);
    res.json({ success: true, message: 'Item removed from pantry' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Update item quantity
app.patch('/api/pantry/:id', (req, res) => {
  try {
    const { id } = req.params;
    const { quantity, expiry_date } = req.body;
    
    if (quantity !== undefined) {
      db.prepare('UPDATE pantry SET quantity = ? WHERE id = ?').run(quantity, id);
    }
    if (expiry_date !== undefined) {
      db.prepare('UPDATE pantry SET expiry_date = ? WHERE id = ?').run(expiry_date, id);
    }
    
    res.json({ success: true, message: 'Item updated' });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// Serve the main app
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.listen(PORT, () => {
  console.log(`🥫 Pantry Tracker running at http://localhost:${PORT}`);
});
