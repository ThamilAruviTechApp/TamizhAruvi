const express = require('express');
const cors = require('cors');
const mqtt = require('mqtt');

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());

const MQTT_BROKER_URL = 'mqtt://test.mosquitto.org:1883';
let client = null;

// Device state management - Single source of truth
const deviceState = {
  lamps: {
    1: { isOn: false, isPending: false },
    2: { isOn: false, isPending: false },
    3: { isOn: false, isPending: false },
    4: { isOn: false, isPending: false },
    5: { isOn: false, isPending: false },
  },
  photobooth: {
    isOn: false,
    brightness: 75,
    pattern: 'photo_solid',
    syncWithBackstage: false,
  },
  backstage: {
    isOn: false,
    brightness: 50,
    pattern: 'solid',
  },
  motor: {
    speed: 0,
    direction: 'stop',
    isRunning: false,
  },
};

// Track active users and their last activity
const activeUsers = new Map();
const ACTIVITY_TIMEOUT = 10000; // 10 seconds

// Endpoint to connect to MQTT broker
app.post('/connect', (req, res) => {
  if (client && client.connected) {
    return res.status(200).send({ message: 'Already connected to MQTT broker' });
  }

  client = mqtt.connect(MQTT_BROKER_URL);

  client.on('connect', () => {
    console.log('Connected to MQTT broker');
    res.status(200).send({ message: 'Successfully connected to MQTT broker' });
  });

  client.on('error', (err) => {
    console.error('MQTT Connection Error:', err);
    if (!res.headersSent) {
      res.status(500).send({ message: 'Failed to connect to MQTT broker', error: err.message });
    }
    client.end();
    client = null;
  });
});

// Endpoint to disconnect from MQTT broker
app.post('/disconnect', (req, res) => {
  if (!client || !client.connected) {
    return res.status(200).send({ message: 'Already disconnected' });
  }

  client.end(true, () => {
    console.log('Disconnected from MQTT broker');
    client = null;
    res.status(200).send({ message: 'Successfully disconnected from MQTT broker' });
  });
});

// Get current device state - READ ONLY
app.get('/state', (req, res) => {
  res.status(200).json({
    devices: deviceState,
    timestamp: Date.now(),
    activeUsers: Array.from(activeUsers.keys()),
  });
});

// Update device state and publish to MQTT
app.post('/control', (req, res) => {
  const { device, action, value, userId } = req.body;

  if (!device || !action) {
    return res.status(400).send({ message: 'Device and action are required' });
  }

  if (!client || !client.connected) {
    return res.status(500).send({ message: 'MQTT client is not connected' });
  }

  // Track user activity
  if (userId) {
    activeUsers.set(userId, Date.now());
  }

  let topic = '';
  let message = '';

  try {
    // Update server state and determine MQTT message
    switch (device) {
      case 'lamp':
        const lampId = value.id;
        if (action === 'toggle') {
          deviceState.lamps[lampId].isOn = !deviceState.lamps[lampId].isOn;
          topic = `tamizhAruvi/lamps/${lampId}/power`;
          message = deviceState.lamps[lampId].isOn ? 'ON' : 'OFF';
        } else if (action === 'all') {
          const turnOn = value.state === 'ON';
          Object.keys(deviceState.lamps).forEach(id => {
            deviceState.lamps[id].isOn = turnOn;
          });
          topic = 'tamizhAruvi/lamps/all/power';
          message = value.state;
        }
        break;

      case 'photobooth':
        if (action === 'power') {
          deviceState.photobooth.isOn = value === 'ON';
          topic = 'tamizhAruvi/photobooth/power';
          message = value;
        } else if (action === 'brightness') {
          deviceState.photobooth.brightness = parseInt(value);
          topic = 'tamizhAruvi/photobooth/brightness';
          message = value;
        } else if (action === 'pattern') {
          deviceState.photobooth.pattern = value;
          topic = 'tamizhAruvi/photobooth/pattern';
          message = value;
        } else if (action === 'sync') {
          deviceState.photobooth.syncWithBackstage = value === 'ON';
          topic = 'tamizhAruvi/photobooth/sync';
          message = value;
        }
        break;

      case 'backstage':
        if (action === 'power') {
          deviceState.backstage.isOn = value === 'ON';
          topic = 'kirus-108light/strip1';
          message = value;
        } else if (action === 'brightness') {
          deviceState.backstage.brightness = parseInt(value);
          topic = 'tamizhAruvi/backstage/brightness';
          message = parseInt(value).toString();
        } else if (action === 'pattern') {
          deviceState.backstage.pattern = value;
          topic = 'tamizhAruvi/backstage/pattern';
          message = value;
        }
        break;

      case 'motor':
        if (action === 'speed') {
          deviceState.motor.speed = parseInt(value);
          topic = 'tamizhAruvi/motor/speed';
          message = parseInt(value).toString();
        } else if (action === 'direction') {
          deviceState.motor.direction = value;
          deviceState.motor.isRunning = value !== 'stop' && deviceState.motor.speed > 0;
          topic = 'tamizhAruvi/motor/direction';
          message = value;
        } else if (action === 'emergency_stop') {
          deviceState.motor.speed = 0;
          deviceState.motor.direction = 'stop';
          deviceState.motor.isRunning = false;
          topic = 'tamizhAruvi/system/emergency_stop';
          message = 'TRIGGERED';
        }
        break;

      default:
        return res.status(400).send({ message: 'Unknown device type' });
    }

    // Publish to MQTT
    client.publish(topic, message, (err) => {
      if (err) {
        console.error('MQTT Publish Error:', err);
        return res.status(500).send({ message: 'Failed to publish message', error: err.message });
      }
      
      console.log(`Published: ${topic} -> ${message}`);
      res.status(200).json({
        message: 'Command sent successfully',
        device,
        action,
        value,
        updatedState: deviceState,
        timestamp: Date.now(),
      });
    });

  } catch (error) {
    console.error('Control Error:', error);
    res.status(500).send({ message: 'Internal server error', error: error.message });
  }
});

// Legacy publish endpoint (deprecated but kept for compatibility)
app.post('/publish', (req, res) => {
  const { topic, message } = req.body;

  if (!topic || message === undefined) {
    return res.status(400).send({ message: 'Topic and message are required' });
  }

  if (!client || !client.connected) {
    return res.status(500).send({ message: 'MQTT client is not connected' });
  }

  console.log(`Trying to publish to ${topic}: ${message}`);

  client.publish(topic, message, (err) => {
    if (err) {
      console.error(`Failed to publish to ${topic}:`, err);
      return res.status(500).send({ message: 'Failed to publish message', error: err.message });
    }
    console.log(`Published to ${topic}: ${message}`);
    res.status(200).send({ message: `Successfully published to ${topic}` });
  });
});

// Endpoint to get connection status
app.get('/status', (req, res) => {
    // Clean up inactive users
    const now = Date.now();
    for (const [userId, lastActivity] of activeUsers) {
      if (now - lastActivity > ACTIVITY_TIMEOUT) {
        activeUsers.delete(userId);
      }
    }

    if (!client) {
        return res.status(200).json({ 
          status: 'disconnected',
          activeUsers: Array.from(activeUsers.keys()),
        });
    }
    if (client.reconnecting) {
        return res.status(200).json({ 
          status: 'connecting',
          activeUsers: Array.from(activeUsers.keys()),
        });
    }
    if (client.connected) {
        return res.status(200).json({ 
          status: 'connected',
          activeUsers: Array.from(activeUsers.keys()),
        });
    }
    return res.status(200).json({ 
      status: 'disconnected',
      activeUsers: Array.from(activeUsers.keys()),
    });
});

app.listen(port, '0.0.0.0', () => {
  console.log(`Server listening at http://localhost:${port}`);
});
