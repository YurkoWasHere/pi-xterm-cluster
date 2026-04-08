const express = require('express');
const http = require('http');
const WebSocket = require('ws');
const { SerialPort } = require('serialport');
const path = require('path');
const fs = require('fs');

const app = express();
const server = http.createServer(app);
const wss = new WebSocket.Server({ server });

app.use(express.static('public'));
app.use(express.json());

const config = {
  ports: []
};

if (fs.existsSync('config.json')) {
  const configData = JSON.parse(fs.readFileSync('config.json', 'utf8'));
  config.ports = configData.ports || [];
}

const activeSerialPorts = new Map();
const clientPortMapping = new Map();

async function listAvailablePorts() {
  try {
    const ports = await SerialPort.list();
    return ports.map(port => ({
      path: port.path,
      manufacturer: port.manufacturer || 'Unknown',
      serialNumber: port.serialNumber || 'Unknown'
    }));
  } catch (error) {
    console.error('Error listing ports:', error);
    return [];
  }
}

function openSerialPort(portConfig) {
  const { path: portPath, baudRate } = portConfig;
  
  if (activeSerialPorts.has(portPath)) {
    console.log(`Port ${portPath} is already open`);
    return activeSerialPorts.get(portPath);
  }

  const port = new SerialPort({
    path: portPath,
    baudRate: parseInt(baudRate),
    autoOpen: false
  });

  port.open((err) => {
    if (err) {
      console.error(`Error opening port ${portPath}:`, err.message);
      activeSerialPorts.delete(portPath);
      return;
    }
    console.log(`Serial port ${portPath} opened at ${baudRate} baud`);
  });

  port.on('data', (data) => {
    const clients = Array.from(clientPortMapping.entries())
      .filter(([_, mapping]) => mapping === portPath)
      .map(([client, _]) => client);
    
    clients.forEach(client => {
      if (client.readyState === WebSocket.OPEN) {
        client.send(JSON.stringify({
          type: 'data',
          port: portPath,
          data: data.toString('base64')
        }));
      }
    });
  });

  port.on('error', (err) => {
    console.error(`Serial port ${portPath} error:`, err.message);
    broadcastPortStatus(portPath, 'error', err.message);
  });

  port.on('close', () => {
    console.log(`Serial port ${portPath} closed`);
    activeSerialPorts.delete(portPath);
    broadcastPortStatus(portPath, 'closed');
  });

  activeSerialPorts.set(portPath, port);
  return port;
}

function broadcastPortStatus(portPath, status, message = '') {
  wss.clients.forEach(client => {
    if (client.readyState === WebSocket.OPEN) {
      client.send(JSON.stringify({
        type: 'portStatus',
        port: portPath,
        status,
        message
      }));
    }
  });
}

wss.on('connection', (ws) => {
  console.log('New WebSocket client connected');
  
  ws.send(JSON.stringify({
    type: 'config',
    ports: config.ports,
    availablePorts: []
  }));

  listAvailablePorts().then(ports => {
    ws.send(JSON.stringify({
      type: 'availablePorts',
      ports
    }));
  });

  ws.on('message', (message) => {
    try {
      const msg = JSON.parse(message);
      
      switch (msg.type) {
        case 'selectPort':
          const { port: portPath } = msg;
          clientPortMapping.set(ws, portPath);
          
          const portConfig = config.ports.find(p => p.path === portPath);
          if (portConfig && !activeSerialPorts.has(portPath)) {
            openSerialPort(portConfig);
          }
          break;
          
        case 'input':
          const selectedPort = clientPortMapping.get(ws);
          if (selectedPort && activeSerialPorts.has(selectedPort)) {
            const serialPort = activeSerialPorts.get(selectedPort);
            const buffer = Buffer.from(msg.data, 'base64');
            serialPort.write(buffer);
          }
          break;
          
        case 'listPorts':
          listAvailablePorts().then(ports => {
            ws.send(JSON.stringify({
              type: 'availablePorts',
              ports
            }));
          });
          break;
      }
    } catch (error) {
      console.error('WebSocket message error:', error);
    }
  });

  ws.on('close', () => {
    clientPortMapping.delete(ws);
    console.log('WebSocket client disconnected');
  });
});

app.get('/api/ports', async (req, res) => {
  const available = await listAvailablePorts();
  res.json({
    configured: config.ports,
    available,
    active: Array.from(activeSerialPorts.keys())
  });
});

app.post('/api/ports', (req, res) => {
  const { path: portPath, baudRate } = req.body;
  
  const existingIndex = config.ports.findIndex(p => p.path === portPath);
  if (existingIndex >= 0) {
    config.ports[existingIndex] = { path: portPath, baudRate };
  } else {
    config.ports.push({ path: portPath, baudRate });
  }
  
  fs.writeFileSync('config.json', JSON.stringify(config, null, 2));
  
  if (!activeSerialPorts.has(portPath)) {
    openSerialPort({ path: portPath, baudRate });
  }
  
  res.json({ success: true, ports: config.ports });
});

app.delete('/api/ports/:port', (req, res) => {
  const portPath = '/' + req.params.port;
  
  if (activeSerialPorts.has(portPath)) {
    const port = activeSerialPorts.get(portPath);
    port.close();
    activeSerialPorts.delete(portPath);
  }
  
  config.ports = config.ports.filter(p => p.path !== portPath);
  fs.writeFileSync('config.json', JSON.stringify(config, null, 2));
  
  res.json({ success: true, ports: config.ports });
});

config.ports.forEach(portConfig => {
  openSerialPort(portConfig);
});

const PORT = process.env.PORT || 3000;
server.listen(PORT, () => {
  console.log(`Server running on http://localhost:${PORT}`);
  console.log(`Configured serial ports: ${config.ports.map(p => `${p.path} @ ${p.baudRate}`).join(', ') || 'None'}`);
});