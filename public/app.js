let terminal;
let fitAddon;
let ws;
let currentPort = null;
const portBuffers = new Map();

function initTerminal() {
    terminal = new Terminal({
        cursorBlink: true,
        fontSize: 14,
        fontFamily: 'Menlo, Monaco, "Courier New", monospace',
        scrollback: 10000,
        theme: {
            background: '#000000',
            foreground: '#00ff00',
            cursor: '#00ff00',
            cursorAccent: '#000000',
            black: '#000000',
            red: '#ff0000',
            green: '#00ff00',
            yellow: '#ffff00',
            blue: '#0000ff',
            magenta: '#ff00ff',
            cyan: '#00ffff',
            white: '#ffffff',
            brightBlack: '#808080',
            brightRed: '#ff0000',
            brightGreen: '#00ff00',
            brightYellow: '#ffff00',
            brightBlue: '#0000ff',
            brightMagenta: '#ff00ff',
            brightCyan: '#00ffff',
            brightWhite: '#ffffff'
        }
    });
    
    fitAddon = new FitAddon.FitAddon();
    terminal.loadAddon(fitAddon);
    
    const webLinksAddon = new WebLinksAddon.WebLinksAddon();
    terminal.loadAddon(webLinksAddon);
    
    terminal.open(document.getElementById('terminal'));
    
    // Add a small delay before initial fit to ensure DOM is ready
    setTimeout(() => {
        fitAddon.fit();
    }, 100);
    
    terminal.writeln('Welcome to Serial Terminal');
    terminal.writeln('Select a serial port from the dropdown or add a new one');
    terminal.writeln('');
    
    terminal.onData(data => {
        if (ws && ws.readyState === WebSocket.OPEN && currentPort) {
            const buffer = new TextEncoder().encode(data);
            const base64 = btoa(String.fromCharCode(...buffer));
            ws.send(JSON.stringify({
                type: 'input',
                data: base64
            }));
        }
    });
    
    window.addEventListener('resize', () => {
        fitAddon.fit();
    });
}

function connectWebSocket() {
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    ws = new WebSocket(`${protocol}//${window.location.host}`);
    
    ws.onopen = () => {
        console.log('WebSocket connected');
        updateConnectionStatus('connected');
        ws.send(JSON.stringify({ type: 'listPorts' }));
    };
    
    ws.onmessage = (event) => {
        const msg = JSON.parse(event.data);
        
        switch (msg.type) {
            case 'config':
                updatePortList(msg.ports);
                updatePortSelect(msg.ports);
                break;
                
            case 'availablePorts':
                console.log('Available ports:', msg.ports);
                break;
                
            case 'data':
                const data = atob(msg.data);
                
                // Store data in port buffer
                if (!portBuffers.has(msg.port)) {
                    portBuffers.set(msg.port, []);
                }
                portBuffers.get(msg.port).push(data);
                
                // If this is the current port, write to terminal
                if (msg.port === currentPort) {
                    terminal.write(data);
                }
                break;
                
            case 'portStatus':
                if (msg.status === 'error') {
                    terminal.writeln(`\r\n\x1b[31mPort error: ${msg.message}\x1b[0m\r\n`);
                } else if (msg.status === 'closed') {
                    terminal.writeln(`\r\n\x1b[33mPort closed\x1b[0m\r\n`);
                    if (msg.port === currentPort) {
                        currentPort = null;
                        document.getElementById('portSelect').value = '';
                    }
                }
                break;
        }
    };
    
    ws.onerror = (error) => {
        console.error('WebSocket error:', error);
        updateConnectionStatus('disconnected');
        terminal.writeln('\r\n\x1b[31mWebSocket connection error\x1b[0m\r\n');
    };
    
    ws.onclose = () => {
        console.log('WebSocket disconnected');
        updateConnectionStatus('disconnected');
        terminal.writeln('\r\n\x1b[31mWebSocket connection closed\x1b[0m\r\n');
        setTimeout(connectWebSocket, 3000);
    };
}

function updateConnectionStatus(status) {
    const statusElement = document.getElementById('connectionStatus');
    statusElement.className = status;
    statusElement.textContent = status.charAt(0).toUpperCase() + status.slice(1);
}

function updatePortSelect(ports) {
    const select = document.getElementById('portSelect');
    const currentValue = select.value;
    
    select.innerHTML = '<option value="">Select a port...</option>';
    ports.forEach(port => {
        const option = document.createElement('option');
        option.value = port.path;
        option.textContent = `${port.path} (${port.baudRate} baud)`;
        select.appendChild(option);
    });
    
    if (currentValue && ports.some(p => p.path === currentValue)) {
        select.value = currentValue;
    }
}

function updatePortList(ports) {
    const list = document.getElementById('portList');
    list.innerHTML = '';
    
    if (ports.length === 0) {
        const li = document.createElement('li');
        li.textContent = 'No ports configured';
        li.style.color = '#666';
        list.appendChild(li);
        return;
    }
    
    ports.forEach(port => {
        const li = document.createElement('li');
        li.innerHTML = `
            <span class="port-info">${port.path} @ ${port.baudRate} baud</span>
        `;
        list.appendChild(li);
    });
}

async function loadPorts() {
    try {
        const response = await fetch('/api/ports');
        const data = await response.json();
        updatePortList(data.configured);
        updatePortSelect(data.configured);
    } catch (error) {
        console.error('Error loading ports:', error);
    }
}

async function addPort() {
    const portPath = document.getElementById('newPort').value.trim();
    const baudRate = document.getElementById('baudRate').value.trim();
    
    if (!portPath || !baudRate) {
        alert('Please enter both port path and baud rate');
        return;
    }
    
    try {
        const response = await fetch('/api/ports', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ path: portPath, baudRate: parseInt(baudRate) })
        });
        
        const data = await response.json();
        if (data.success) {
            updatePortList(data.ports);
            updatePortSelect(data.ports);
            document.getElementById('newPort').value = '';
            terminal.writeln(`\r\n\x1b[32mAdded port: ${portPath} @ ${baudRate} baud\x1b[0m\r\n`);
        }
    } catch (error) {
        console.error('Error adding port:', error);
        terminal.writeln(`\r\n\x1b[31mError adding port: ${error.message}\x1b[0m\r\n`);
    }
}


document.addEventListener('DOMContentLoaded', () => {
    initTerminal();
    connectWebSocket();
    loadPorts();
    
    document.getElementById('portSelect').addEventListener('change', (e) => {
        const selectedPort = e.target.value;
        if (selectedPort) {
            currentPort = selectedPort;
            terminal.clear();
            terminal.writeln(`\x1b[32mConnected to ${selectedPort}\x1b[0m`);
            terminal.writeln('');
            
            // Restore buffer for this port
            if (portBuffers.has(selectedPort)) {
                const buffer = portBuffers.get(selectedPort);
                buffer.forEach(data => {
                    terminal.write(data);
                });
                // Ensure fit and scroll to bottom after restoring buffer
                setTimeout(() => {
                    fitAddon.fit();
                    terminal.scrollToBottom();
                    // Force a refresh to ensure bottom lines are visible
                    terminal.refresh(0, terminal.rows - 1);
                }, 50);
            }
            
            if (ws && ws.readyState === WebSocket.OPEN) {
                ws.send(JSON.stringify({
                    type: 'selectPort',
                    port: selectedPort
                }));
            }
        } else {
            currentPort = null;
            terminal.writeln('\r\n\x1b[33mDisconnected from serial port\x1b[0m\r\n');
        }
    });
    
    document.getElementById('refreshPorts').addEventListener('click', () => {
        if (ws && ws.readyState === WebSocket.OPEN) {
            ws.send(JSON.stringify({ type: 'listPorts' }));
        }
        loadPorts();
    });
    
    document.getElementById('addPort').addEventListener('click', addPort);
    
    document.getElementById('baudRate').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            addPort();
        }
    });
    
    document.getElementById('newPort').addEventListener('keypress', (e) => {
        if (e.key === 'Enter') {
            addPort();
        }
    });
});