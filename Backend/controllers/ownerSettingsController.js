// Backend/controllers/ownerSettingsController.js
const db = require('../config/db');
const {
  EVENTS,
  SETTING_PREFIX,
  SETTING_TYPE,
  getNotificationColumns,
  loadOwnerPreferences,
} = require('../services/ownerNotificationService');

// Works whether config/db exports a callback pool or a promise pool
const pool = typeof db.promise === 'function' ? db.promise() : db;

const CHANNEL_LABELS = { app: 'in the app', email: 'by email' };

// Mandatory events (procurement updates) are always sent in the app and by email.
// They are returned as locked so the settings page shows "Always on" instead of switches,
// and they are never saved, because the owner's choice does not apply to them.
const withLockedEvents = (preferences) => {
  const result = { ...preferences };
  EVENTS.filter((event) => event.mandatory).forEach((event) => {
    result[event.id] = { app: true, email: true, locked: true };
  });
  return result;
};

// GET /api/settings
const getSettings = async (req, res) => {
  try {
    return res.json(withLockedEvents(await loadOwnerPreferences(req.user.id)));
  } catch (err) {
    console.error('getSettings error:', err.message);
    return res.status(500).json({ message: 'Could not load your settings.' });
  }
};

// PUT /api/settings
// Body: { lowStock: { app, email }, supplierQuote: { app, email }, ... }
const saveSettings = async (req, res) => {
  try {
    const body = req.body;
    if (!body || typeof body !== 'object' || Array.isArray(body)) {
      return res.status(400).json({ message: 'No preferences were sent.' });
    }

    // Check everything first, so nothing is saved if one choice is wrong
    const choices = [];
    for (const event of EVENTS) {
      // Always on: nothing to check and nothing to save
      if (event.mandatory) continue;

      const sent = body[event.id];
      if (!sent || typeof sent !== 'object') {
        return res.status(400).json({ message: `Missing settings for "${event.label}".` });
      }

      const choice = {};
      for (const channel of ['app', 'email']) {
        if (event.available[channel]) {
          if (typeof sent[channel] !== 'boolean') {
            return res.status(400).json({
              message: `Choose On or Off for "${event.label}" ${CHANNEL_LABELS[channel]}.`,
            });
          }
          choice[channel] = sent[channel];
        } else {
          choice[channel] = false;
        }
      }

      choices.push({
        // The setting is found by its Title; NotificationType must be a valid enum value
        title: `${SETTING_PREFIX}${event.key}`,
        message: JSON.stringify({ inApp: choice.app, email: choice.email }),
      });
    }

    const ownerId = req.user.id;
    const { ownerColumn, idColumn } = await getNotificationColumns();

    for (const choice of choices) {
      const [existing] = await pool.query(
        `SELECT \`${idColumn}\` AS id
           FROM notifications
          WHERE \`${ownerColumn}\` = ? AND Title = ?
          ORDER BY \`${idColumn}\` LIMIT 1`,
        [ownerId, choice.title]
      );

      if (existing.length > 0) {
        await pool.query(
          `UPDATE notifications SET Message = ?, IsRead = 1 WHERE \`${idColumn}\` = ?`,
          [choice.message, existing[0].id]
        );
      } else {
        await pool.query(
          `INSERT INTO notifications (\`${ownerColumn}\`, Title, Message, NotificationType, IsRead)
           VALUES (?, ?, ?, ?, 1)`,
          [ownerId, choice.title, choice.message, SETTING_TYPE]
        );
      }
    }

    return res.json(withLockedEvents(await loadOwnerPreferences(ownerId)));
  } catch (err) {
    console.error('saveSettings error:', err.message);
    return res.status(500).json({ message: 'Could not save your settings.' });
  }
};

module.exports = { getSettings, saveSettings };