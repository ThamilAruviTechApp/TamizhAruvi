const express = require('express');
const cors = require('cors');
const mqtt = require('mqtt');

const app = express();
const port = 3000;

app.use(cors());
app.use(express.json());

const MQTT_BROKER_URL = 'mqtt://test.mosquitto.org:1883';
let client = null;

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

// Endpoint to publish a message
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
    if (!client) {
        return res.status(200).json({ status: 'disconnected' });
    }
    if (client.reconnecting) {
        return res.status(200).json({ status: 'connecting' });
    }
    if (client.connected) {
        return res.status(200).json({ status: 'connected' });
    }
    return res.status(200).json({ status: 'disconnected' });
});


app.listen(port, '0.0.0.0', () => {
  console.log(`Server listening at http://localhost:${port}`);
});
