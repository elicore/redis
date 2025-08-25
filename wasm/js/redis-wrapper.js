/**
 * Redis WASM - JavaScript API Wrapper
 * Provides a high-level interface for the Redis WASM module with comprehensive features
 * including persistence, WebSocket server, pipeline operations, and pub/sub functionality
 */

/**
 * Main Redis WASM class providing high-level API
 */
let _sharedWasmModule = null; // Completely disable caching for testing

class RedisWASM {
    constructor() {
        this.wasmModule = null;
        this.initialized = false;
        this.webSocketServer = null;
        this.persistenceEnabled = false;
        this.callbacks = new Map();
        this.persistenceTimer = null;
        this._isNode = typeof process === 'object' && process.versions && process.versions.node;
        this._isBrowser = typeof window === 'object';
    }

    /**
     * Initialize Redis WASM instance
     * @param {Object} config Configuration options
     * @param {number} config.maxMemory Maximum memory usage in bytes
     * @param {boolean} config.enableWebSocketServer Enable WebSocket server
     * @param {number} config.webSocketPort WebSocket server port
     * @param {boolean} config.enablePersistence Enable IndexedDB/file persistence
     * @param {number} config.persistenceInterval Persistence interval in ms
     * @param {string} config.wasmPath Path to WASM module file
     * @returns {Promise<void>}
     */
    async init(config = {}) {
        if (this.initialized) {
            throw new Error('Redis WASM already initialized');
        }

        try {
            // Load WASM module
            this.wasmModule = await this._loadWASMModule(config.wasmPath);

            // Initialize Redis core
            const result = this.wasmModule.ccall('redis_init', 'number', [], []);
            if (result !== 0) {
                throw new Error('Failed to initialize Redis core');
            }

            // Mark as initialized after core initialization succeeds
            this.initialized = true;

            // Configure memory limit (this is optional and may fail)
            if (config.maxMemory) {
                try {
                    await this.command('CONFIG', 'SET', 'maxmemory', config.maxMemory.toString());
                } catch (error) {
                    console.warn('Failed to set memory limit:', error.message);
                }
            }

            // Set up WebSocket server if enabled
            if (config.enableWebSocketServer) {
                await this._setupWebSocketServer(config.webSocketPort || 6379);
            }

            // Set up persistence if enabled
            if (config.enablePersistence) {
                this.persistenceEnabled = true;
                await this._loadPersistedData();
                this._setupPeriodicPersistence(config.persistenceInterval || 30000);
            }

        } catch (error) {
            this.initialized = false;
            this.wasmModule = null;
            throw new Error(`Redis WASM initialization failed: ${error.message}`);
        }
    }

    /**
     * Execute Redis command
     * @param {string} cmd Command name
     * @param {...any} args Command arguments
     * @returns {Promise<any>} Command result
     */
    async command(cmd, ...args) {
        if (!this.initialized) {
            throw new Error('Redis WASM not initialized');
        }

        // Format command string
        const cmdArray = [cmd, ...args];
        const cmdStr = this._formatCommand(cmdArray);

        try {
            // Execute command in WASM using ccall for proper string marshalling
            const resultStr = this.wasmModule.ccall('redis_command', 'string', ['string'], [cmdStr]);
            if (!resultStr) {
                throw new Error('Command execution failed');
            }

            return this._parseRedisResponse(resultStr);
        } catch (error) {
            throw new Error(`Command execution failed: ${error.message}`);
        }
    }

    /**
     * Execute pipeline of commands
     * @param {Array<Array>} commands Array of command arrays
     * @returns {Promise<Array>} Array of results
     */
    async pipeline(commands) {
        if (!this.initialized) {
            throw new Error('Redis WASM not initialized');
        }

        const results = [];
        for (const cmd of commands) {
            try {
                const result = await this.command(...cmd);
                results.push({ result, error: null });
            } catch (error) {
                results.push({ result: null, error: error.message });
            }
        }
        return results;
    }

    /**
     * Subscribe to Redis pub/sub
     * @param {string} pattern Channel pattern
     * @param {Function} callback Callback function
     * @returns {Promise<any>}
     */
    subscribe(pattern, callback) {
        if (!this.initialized) {
            throw new Error('Redis WASM not initialized');
        }

        this.callbacks.set(pattern, callback);
        return this.command('SUBSCRIBE', pattern);
    }

    /**
     * Unsubscribe from Redis pub/sub
     * @param {string} pattern Channel pattern
     * @returns {Promise<any>}
     */
    unsubscribe(pattern) {
        if (!this.initialized) {
            throw new Error('Redis WASM not initialized');
        }

        this.callbacks.delete(pattern);
        return this.command('UNSUBSCRIBE', pattern);
    }

    /**
     * Save data to persistence layer
     * @returns {Promise<void>}
     */
    async save() {
        if (!this.initialized) {
            throw new Error('Redis WASM not initialized');
        }

        if (!this.persistenceEnabled) {
            throw new Error('Persistence not enabled');
        }

        try {
            const jsonData = this.wasmModule.ccall('redis_export_db', 'string', [], []);
            if (!jsonData) {
                throw new Error('Failed to export database');
            }

            if (this._isBrowser) {
                await this._saveToIndexedDB(jsonData);
            } else if (this._isNode) {
                await this._saveToFile(jsonData);
            }
        } catch (error) {
            throw new Error(`Failed to export database: ${error.message}`);
        }
    }

    /**
     * Load data from persistence layer
     * @returns {Promise<void>}
     */
    async load() {
        if (!this.initialized) {
            throw new Error('Redis WASM not initialized');
        }

        if (!this.persistenceEnabled) {
            throw new Error('Persistence not enabled');
        }

        let jsonData;
        if (this._isBrowser) {
            jsonData = await this._loadFromIndexedDB();
        } else if (this._isNode) {
            jsonData = await this._loadFromFile();
        }

        if (jsonData) {
            try {
                const result = this.wasmModule.ccall('redis_import_db', 'number', ['string'], [jsonData]);
                if (result !== 0) {
                    throw new Error('Failed to import database');
                }
            } catch (error) {
                throw new Error(`Failed to import database: ${error.message}`);
            }
        }
    }

    /**
     * Get Redis statistics
     * @returns {Object} Statistics object
     */
    getStats() {
        if (!this.wasmModule) {
            return {
                memoryUsage: 0,
                initialized: false,
                webSocketEnabled: false,
                persistenceEnabled: false
            };
        }

        const memoryUsage = this.wasmModule.ccall('redis_memory_usage', 'number', [], []);
        return {
            memoryUsage,
            initialized: this.initialized,
            webSocketEnabled: !!this.webSocketServer,
            persistenceEnabled: this.persistenceEnabled
        };
    }

    /**
     * Close Redis instance and cleanup resources
     * @returns {Promise<void>}
     */
    async close() {
        if (!this.initialized) return;

        try {
            // Save data if persistence enabled
            if (this.persistenceEnabled) {
                await this.save();
            }

            // Clear persistence timer
            if (this.persistenceTimer) {
                clearInterval(this.persistenceTimer);
                this.persistenceTimer = null;
            }

            // Close WebSocket server
            if (this.webSocketServer) {
                if (typeof this.webSocketServer.close === 'function') {
                    this.webSocketServer.close();
                }
                this.webSocketServer = null;
            }

            // Cleanup WASM
            if (this.wasmModule && typeof this.wasmModule.ccall === 'function') {
                this.wasmModule.ccall('redis_cleanup', null, [], []);
            }

            this.initialized = false;
        } catch (error) {
            throw error;
        }
    }

    // Private methods

    /**
     * Load WASM module
     * @param {string} wasmPath Optional path to WASM module
     * @returns {Promise<Object>} WASM module
     * @private
     */
    async _loadWASMModule(wasmPath) {
        // Reuse a single instantiated WASM module across RedisWASM instances.
        // Multiple full module instantiations in the same Node process were
        // causing intermittent "null function or function signature mismatch"
        // errors due to runtime reinitialization/listener duplication.
        // Reusing the created module keeps isolation via calling `redis_init`
        // on each instance while avoiding multiple Emscripten runtimes.
        // Force fresh module load to pick up latest fixes
        _sharedWasmModule = null;

        try {
            let createRedisModule;
            if (this._isNode) {
                // Node.js environment
                const path = require('path');
                const modulePath = wasmPath || path.join(__dirname, '..', 'build', 'redis.js');

                // Try dynamic import first, fallback to require
                try {
                    const moduleImport = await import('file://' + path.resolve(modulePath));
                    createRedisModule = moduleImport.default || moduleImport;
                } catch (e) {
                    createRedisModule = require(modulePath);
                }
            } else {
                // Browser environment
                const modulePath = wasmPath || './redis.js';
                const moduleImport = await import(modulePath);
                createRedisModule = moduleImport.default || moduleImport;
            }

            if (typeof createRedisModule !== 'function') {
                if (createRedisModule && typeof createRedisModule.default === 'function') {
                    createRedisModule = createRedisModule.default;
                } else {
                    throw new Error('Invalid WASM module export');
                }
            }

            _sharedWasmModule = await createRedisModule({
                onRuntimeInitialized: () => {
                    // Runtime initialized
                },
                print: (text) => {
                    // Suppress WASM output in production
                },
                printErr: (text) => {
                    console.error('[Redis WASM Error]', text);
                }
            });
            return _sharedWasmModule;
        } catch (error) {
            throw new Error(`Failed to load WASM module: ${error.message}`);
        }
    }

    /**
     * Format command array to string
     * @param {Array} cmdArray Command array
     * @returns {string} Formatted command string
     * @private
     */
    _formatCommand(cmdArray) {
        return cmdArray.map(arg => {
            const str = typeof arg === 'string' ? arg : String(arg);
            // Empty string must be quoted explicitly so sdssplitargs parses it as a token
            if (str.length === 0) {
                return '""';
            }
            // Quote arguments that contain spaces or special characters
            if (str.includes(' ') || str.includes('"') || str.includes("'") ||
                str.includes('\\') || str.includes('\n') || str.includes('\r') ||
                str.includes('\t')) {
                // Escape quotes and backslashes, then wrap in quotes
                return '"' + str.replace(/\\/g, '\\\\').replace(/"/g, '\\"') + '"';
            }
            return str;
        }).join(' ');
    }


    /**
     * Parse Redis protocol response
     * @param {string} response RESP response string
     * @returns {any} Parsed response
     * @private
     */
    _parseRedisResponse(response) {
        if (!response) return null;

        const firstChar = response[0];
        const content = response.slice(1);

        switch (firstChar) {
            case '+': // Simple string
                return content.replace(/\r\n$/, '');
            case '-': // Error
                throw new Error(content.replace(/\r\n$/, ''));
            case ':': // Integer
                return parseInt(content.replace(/\r\n$/, ''), 10);
            case '$': // Bulk string
                const lines = content.split('\r\n');
                const length = parseInt(lines[0], 10);
                if (length === -1) return null;
                return lines[1] || '';
            case '*': // Array
                return this._parseArray(content);
            default:
                return response.replace(/\r\n$/, '');
        }
    }

    /**
     * Parse Redis array response
     * @param {string} content Array content
     * @returns {Array} Parsed array
     * @private
     */
    _parseArray(content) {
        const lines = content.split('\r\n');
        const count = parseInt(lines[0], 10);

        if (count === -1) return null;
        if (count === 0) return [];

        const result = [];
        let lineIndex = 1;

        for (let i = 0; i < count; i++) {
            if (lineIndex >= lines.length) break;

            const itemType = lines[lineIndex][0];
            const itemContent = lines[lineIndex].slice(1);

            switch (itemType) {
                case '$':
                    const len = parseInt(itemContent, 10);
                    lineIndex++;
                    if (len === -1) {
                        result.push(null);
                    } else {
                        result.push(lines[lineIndex] || '');
                        lineIndex++;
                    }
                    break;
                case ':':
                    result.push(parseInt(itemContent, 10));
                    lineIndex++;
                    break;
                case '+':
                    result.push(itemContent);
                    lineIndex++;
                    break;
                default:
                    result.push(lines[lineIndex]);
                    lineIndex++;
            }
        }

        return result;
    }

    /**
     * Set up WebSocket server for Redis protocol
     * @param {number} port Server port
     * @returns {Promise<void>}
     * @private
     */
    async _setupWebSocketServer(port) {
        if (this._isNode) {
            try {
                const WebSocket = require('ws');
                this.webSocketServer = new WebSocket.Server({ port });

                this.webSocketServer.on('connection', (ws) => {
                    this._handleWebSocketConnection(ws);
                });

            } catch (error) {
                // WebSocket server setup failed - continue without it
            }
        } else {
            // WebSocket server only supported in Node.js environment
        }
    }

    /**
     * Handle WebSocket connection
     * @param {WebSocket} ws WebSocket connection
     * @private
     */
    _handleWebSocketConnection(ws) {
        ws.on('message', async (data) => {
            try {
                const message = data.toString();
                const commands = this._parseRESPCommand(message);

                if (commands.length > 0) {
                    const result = await this.command(...commands);
                    const response = this._formatRESPResponse(result);
                    ws.send(response);
                }
            } catch (error) {
                const errorResponse = `-ERR ${error.message}\r\n`;
                ws.send(errorResponse);
            }
        });

        ws.on('error', (error) => {
            // WebSocket error occurred
        });
    }

    /**
     * Parse RESP protocol command
     * @param {string} message RESP message
     * @returns {Array} Command array
     * @private
     */
    _parseRESPCommand(message) {
        // Simplified RESP parser
        const lines = message.trim().split('\r\n');
        const commands = [];

        for (const line of lines) {
            if (line.startsWith('*')) {
                // Array count - ignore for now
                continue;
            } else if (line.startsWith('$')) {
                // Bulk string length - ignore for now
                continue;
            } else if (line.length > 0) {
                commands.push(line);
            }
        }

        return commands;
    }

    /**
     * Format response in RESP protocol
     * @param {any} result Command result
     * @returns {string} RESP formatted response
     * @private
     */
    _formatRESPResponse(result) {
        if (result === null) {
            return '$-1\r\n';
        } else if (typeof result === 'string') {
            return `+${result}\r\n`;
        } else if (typeof result === 'number') {
            return `:${result}\r\n`;
        } else if (Array.isArray(result)) {
            let response = `*${result.length}\r\n`;
            for (const item of result) {
                if (typeof item === 'string') {
                    response += `$${item.length}\r\n${item}\r\n`;
                } else {
                    response += this._formatRESPResponse(item);
                }
            }
            return response;
        } else {
            return `+${String(result)}\r\n`;
        }
    }

    /**
     * Load persisted data on initialization
     * @returns {Promise<void>}
     * @private
     */
    async _loadPersistedData() {
        try {
            await this.load();
        } catch (error) {
            // Failed to load persisted data - continue without it
        }
    }

    /**
     * Set up periodic persistence
     * @param {number} interval Persistence interval in milliseconds
     * @private
     */
    _setupPeriodicPersistence(interval) {
        this.persistenceTimer = setInterval(async () => {
            try {
                await this.save();
            } catch (error) {
                // Periodic persistence failed - continue
            }
        }, interval);
    }

    /**
     * Save data to IndexedDB (browser)
     * @param {string} data JSON data
     * @returns {Promise<void>}
     * @private
     */
    async _saveToIndexedDB(data) {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('RedisWASM', 1);

            request.onerror = () => reject(new Error('Failed to open IndexedDB'));

            request.onsuccess = () => {
                const db = request.result;
                const transaction = db.transaction(['data'], 'readwrite');
                const store = transaction.objectStore('data');

                const putRequest = store.put({ id: 'redis-data', data, timestamp: Date.now() });

                putRequest.onsuccess = () => resolve();
                putRequest.onerror = () => reject(new Error('Failed to save to IndexedDB'));
            };

            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains('data')) {
                    db.createObjectStore('data', { keyPath: 'id' });
                }
            };
        });
    }

    /**
     * Load data from IndexedDB (browser)
     * @returns {Promise<string|null>} JSON data or null
     * @private
     */
    async _loadFromIndexedDB() {
        return new Promise((resolve, reject) => {
            const request = indexedDB.open('RedisWASM', 1);

            request.onerror = () => reject(new Error('Failed to open IndexedDB'));

            request.onsuccess = () => {
                const db = request.result;
                const transaction = db.transaction(['data'], 'readonly');
                const store = transaction.objectStore('data');
                const getRequest = store.get('redis-data');

                getRequest.onsuccess = () => {
                    const result = getRequest.result;
                    resolve(result ? result.data : null);
                };

                getRequest.onerror = () => reject(new Error('Failed to load from IndexedDB'));
            };

            request.onupgradeneeded = () => {
                const db = request.result;
                if (!db.objectStoreNames.contains('data')) {
                    db.createObjectStore('data', { keyPath: 'id' });
                }
            };
        });
    }

    /**
     * Save data to file (Node.js)
     * @param {string} data JSON data
     * @returns {Promise<void>}
     * @private
     */
    async _saveToFile(data) {
        const fs = require('fs').promises;
        const path = require('path');
        const os = require('os');

        const dataDir = path.join(os.tmpdir(), 'redis-wasm');
        const dataFile = path.join(dataDir, 'redis-data.json');

        try {
            await fs.mkdir(dataDir, { recursive: true });
            await fs.writeFile(dataFile, data, 'utf8');
        } catch (error) {
            throw new Error(`Failed to save to file: ${error.message}`);
        }
    }

    /**
     * Load data from file (Node.js)
     * @returns {Promise<string|null>} JSON data or null
     * @private
     */
    async _loadFromFile() {
        const fs = require('fs').promises;
        const path = require('path');
        const os = require('os');

        const dataFile = path.join(os.tmpdir(), 'redis-wasm', 'redis-data.json');

        try {
            const data = await fs.readFile(dataFile, 'utf8');
            return data;
        } catch (error) {
            if (error.code === 'ENOENT') {
                return null; // File doesn't exist yet
            }
            throw new Error(`Failed to load from file: ${error.message}`);
        }
    }
}

// Export for use as module or global
if (typeof module !== 'undefined' && module.exports) {
    module.exports = RedisWASM;
} else if (typeof window !== 'undefined') {
    window.RedisWASM = RedisWASM;
} else if (typeof self !== 'undefined') {
    self.RedisWASM = RedisWASM;
}
