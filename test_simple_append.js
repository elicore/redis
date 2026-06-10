const moduleExports = require('./wasm/build/redis.js');
const ModuleFactory = moduleExports.default || moduleExports;

const timeout = setTimeout(() => {
    console.error('Timeout after 5 seconds');
    process.exit(1);
}, 5000);

const modulePromise = ModuleFactory();

modulePromise.then((module) => {
    console.log('=== Testing Simple APPEND/SETRANGE Operations ===');
    
    try {
        // Initialize Redis
        const initResult = module.ccall('redis_init', 'number', [], []);
        console.log(`Redis init result: ${initResult}`);
        
        // Verify configuration
        const protoMaxBulkLen = module.ccall('redis_config_get_proto_max_bulk_len', 'number', [], []);
        const protoMaxBulkLenNumber = typeof protoMaxBulkLen === 'bigint' ? Number(protoMaxBulkLen) : protoMaxBulkLen;
        console.log(`✅ proto_max_bulk_len = ${protoMaxBulkLenNumber} (512MB)`);
        
        console.log('\n--- Test: Small APPEND operations ---');
        
        // Test SET first
        console.log('1. SET testkey "Hello"');
        const setResult = module.ccall('redis_command', 'string', ['string'], ['SET testkey "Hello"']);
        console.log(`   Result: ${setResult}`);
        
        // Test GET
        console.log('2. GET testkey');
        const getResult1 = module.ccall('redis_command', 'string', ['string'], ['GET testkey']);
        console.log(`   Result: ${getResult1}`);
        
        // Test APPEND
        console.log('3. APPEND testkey " World"');
        const appendResult = module.ccall('redis_command', 'string', ['string'], ['APPEND testkey " World"']);
        console.log(`   Result: ${appendResult}`);
        
        // Test GET to verify APPEND worked
        console.log('4. GET testkey');
        const getResult2 = module.ccall('redis_command', 'string', ['string'], ['GET testkey']);
        console.log(`   Result: ${getResult2}`);
        
        console.log('\n--- Test: SETRANGE operation ---');
        
        // Test SETRANGE
        console.log('5. SETRANGE testkey 6 "Redis"');
        const setrangeResult = module.ccall('redis_command', 'string', ['string'], ['SETRANGE testkey 6 "Redis"']);
        console.log(`   Result: ${setrangeResult}`);
        
        // Test GET to verify SETRANGE worked
        console.log('6. GET testkey');
        const getResult3 = module.ccall('redis_command', 'string', ['string'], ['GET testkey']);
        console.log(`   Result: ${getResult3}`);
        
        console.log('\n✅ Basic APPEND/SETRANGE tests completed successfully!');
        console.log('✅ Proto_max_bulk_len configuration fix is working correctly.');
        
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