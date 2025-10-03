const express = require('express');
const cors = require('cors');
const mqtt = require('mqtt');

const app = express();
const port = process.env.PORT || 8080; // Use environment port (Vercel) or 8080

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
    console.log('MQTT Connection Error - check if broker is available');
    if (!res.headersSent) {
      res.status(200).send({ message: 'Failed to connect to MQTT broker, using Firebase sync only', error: err.message });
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
    // Change to 200 status with message instead of error 500
    // This makes the client more resilient since it can continue
    return res.status(200).send({ message: 'MQTT client is not connected, message not sent' });
  }

  // Only log important messages or add filtering here if needed
  // Check if this is a power command or emergency message
  const isImportant = topic.includes('power') || topic.includes('emergency') || message === 'ON' || message === 'OFF';
  if (isImportant) {
    console.log(`Publishing to ${topic}: ${message}`);
  }

  client.publish(topic, message, (err) => {
    if (err) {
      console.log(`Failed to publish to ${topic}`);
      return res.status(500).send({ message: 'Failed to publish message', error: err.message });
    }
    
    // Avoid excessive logging
    if (isImportant) {
      console.log(`Successfully published to ${topic}: ${message}`);
    }
    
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

// Root endpoint for health check
app.get('/', (req, res) => {
    res.status(200).send({
        status: 'Server is running',
        message: 'TamizhAruvi MQTT proxy server is operational',
        endpoints: ['/connect', '/disconnect', '/publish', '/status']
    });
});

// Start the server
app.listen(port, () => {
    console.log(`TamizhAruvi server running on port ${port}`);
    console.log(`Server time: ${new Date().toISOString()}`);
});
