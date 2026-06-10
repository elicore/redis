const fs = require('fs');
const path = require('path');

// Check if wasm build exists
const wasmBuildPath = path.join(__dirname, 'wasm', 'build', 'redis.js');
console.log('WASM build path:', wasmBuildPath);
console.log('WASM build exists:', fs.existsSync(wasmBuildPath));

if (!fs.existsSync(wasmBuildPath)) {
    console.error('WASM build not found!');
    process.exit(1);
}

// Try loading the module
let ModuleFactory;
try {
    const moduleExports = require('./wasm/build/redis.js');
    ModuleFactory = moduleExports.default || moduleExports;
    console.log('Module loaded successfully');
    console.log('Module type:', typeof ModuleFactory);
} catch (error) {
    console.error('Failed to load module:', error);
    process.exit(1);
}

console.log('Attempting to initialize...');

// Set a timeout
const timeout = setTimeout(() => {
    console.error('Timeout after 5 seconds');
    process.exit(1);
}, 5000);

const modulePromise = ModuleFactory();

modulePromise.then((module) => {
    console.log('Module promise resolved');
    console.log('Module methods available:', typeof module.ccall, typeof module.cwrap);
    
    try {
        // Initialize Redis
        const initResult = module.ccall('redis_init', 'number', [], []);
        console.log("Redis init result:", initResult);
        
        // Get configuration
        const protoMaxBulkLen = module.ccall('redis_config_get_proto_max_bulk_len', 'number', [], []);
        console.log("proto_max_bulk_len =", protoMaxBulkLen);
        
        const expectedValue = 512 * 1024 * 1024;
        console.log("Expected value =", expectedValue);
        
        // Handle BigInt comparison
        const protoMaxBulkLenNumber = typeof protoMaxBulkLen === 'bigint' ? Number(protoMaxBulkLen) : protoMaxBulkLen;
        console.log("Values match =", protoMaxBulkLenNumber === expectedValue);
        
        clearTimeout(timeout);
        process.exit(0);
    } catch (error) {
        console.error("Error during execution:", error);
        clearTimeout(timeout);
        process.exit(1);
    }
}).catch((error) => {
    console.error('Module promise rejected:', error);
    clearTimeout(timeout);
    process.exit(1);
});