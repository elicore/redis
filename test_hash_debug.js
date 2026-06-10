const moduleExports = require('./wasm/build/redis.js');
const ModuleFactory = moduleExports.default || moduleExports;

const timeout = setTimeout(() => {
    console.error('Timeout after 5 seconds');
    process.exit(1);
}, 5000);

const modulePromise = ModuleFactory();

modulePromise.then((module) => {
    console.log('=== Hash Encoding Debug Test ===');
    
    try {
        // Initialize Redis
        const initResult = module.ccall('redis_init', 'number', [], []);
        console.log(`Redis init result: ${initResult}`);
        
        // Run the hash encoding debug function
        console.log('\n--- Running hash encoding diagnostics ---');
        module.ccall('redis_debug_hash_encoding', null, [], []);
        
        clearTimeout(timeout);
        process.exit(0);
        
    } catch (error) {
        console.error("❌ Error during execution:", error);
        clearTimeout(timeout);
        process.exit(1);
    }
}).catch((error) => {
    console.error('❌ Module promise rejected:', error);
    clearTimeout(timeout);
    process.exit(1);
});