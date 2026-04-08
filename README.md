# Serial Terminal Web Interface

A web-based terminal interface for connecting to serial ports using xterm.js.

## Features

- Connect to multiple serial ports simultaneously
- Configurable baud rates (115200, 1500000, or custom)
- Real-time bidirectional data streaming via WebSockets
- Web-based terminal interface using xterm.js
- Dynamic port configuration through web UI
- Persistent port configuration in `config.json`

## Installation

1. Install dependencies:
```bash
npm install
```

2. Configure serial ports in `config.json` (optional - you can also add ports via the web UI):
```json
{
  "ports": [
    {
      "path": "/dev/ttyUSB0",
      "baudRate": 115200
    },
    {
      "path": "/dev/ttyUSB1", 
      "baudRate": 1500000
    }
  ]
}
```

3. Start the server:
```bash
npm start
```

Or for development with auto-reload:
```bash
npm run dev
```

4. Open your browser and navigate to:
```
http://localhost:3000
```

## Usage

### Via Web Interface

1. **Add a Serial Port**: 
   - Enter the port path (e.g., `/dev/ttyUSB0`)
   - Enter the baud rate (e.g., `115200`)
   - Click "Add Port"

2. **Connect to a Port**:
   - Select a port from the dropdown menu
   - The terminal will connect automatically

3. **Interact with the Serial Device**:
   - Type in the terminal to send data
   - Received data appears in real-time

4. **Remove a Port**:
   - Click "Remove" next to the port in the configured ports list

### API Endpoints

- `GET /api/ports` - List all configured, available, and active ports
- `POST /api/ports` - Add a new port configuration
- `DELETE /api/ports/:port` - Remove a port configuration

## Requirements

- Node.js 14+ 
- Access to serial ports (may require sudo on Linux)
- Modern web browser with WebSocket support

## Troubleshooting

### Permission Denied on Linux

If you get permission errors accessing serial ports:

```bash
# Add user to dialout group
sudo usermod -a -G dialout $USER

# Logout and login again for changes to take effect
```

### Port Not Found

- Ensure the serial device is connected
- Check the correct port path with: `ls /dev/tty*`
- On Windows, ports are typically `COM1`, `COM2`, etc.
- On macOS, ports are typically `/dev/tty.usbserial-*`

## Architecture

- **Backend**: Node.js + Express + SerialPort + WebSocket
- **Frontend**: xterm.js + Vanilla JavaScript
- **Communication**: WebSocket for real-time bidirectional data streaming
- **Configuration**: JSON file for persistent port settings