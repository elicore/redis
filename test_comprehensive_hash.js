const moduleExports = require('./wasm/build/redis.js');
const ModuleFactory = moduleExports.default || moduleExports;

const timeout = setTimeout(() => {
    console.error('Timeout after 10 seconds');
    process.exit(1);
}, 10000);

const modulePromise = ModuleFactory();

modulePromise.then((module) => {
    console.log('=== Comprehensive Hash Operations Test ===');
    
    try {
        // Initialize Redis
        const initResult = module.ccall('redis_init', 'number', [], []);
        console.log(`Redis init result: ${initResult}`);
        
        // Test multiple HSET operations
        console.log('\n--- Testing Multiple Hash Operations ---');
        
        // Test 1: HSET with small values (should stay as listpack)
        console.log('\n1. Testing HSET with small values:');
        let response1 = module.ccall('redis_command', 'string', ['string'], ['HSET smallhash field1 value1']);
        console.log('HSET smallhash field1 value1:', response1);
        
        response1 = module.ccall('redis_command', 'string', ['string'], ['HSET smallhash field2 value2']);
        console.log('HSET smallhash field2 value2:', response1);
        
        // Test HGET
        const getResponse1 = module.ccall('redis_command', 'string', ['string'], ['HGET smallhash field1']);
        console.log('HGET smallhash field1:', getResponse1);
        
        // Test HGETALL
        const getAllResponse1 = module.ccall('redis_command', 'string', ['string'], ['HGETALL smallhash']);
        console.log('HGETALL smallhash:', getAllResponse1);
        
        // Test 2: HSET with large values (should convert to hash table)
        console.log('\n2. Testing HSET with large values:');
        const largeValue = 'x'.repeat(100); // 100 chars > 64 char limit
        const hsetLarge = `HSET largehash bigfield ${largeValue}`;
        const response2 = module.ccall('redis_command', 'string', ['string'], [hsetLarge]);
        console.log('HSET with large value (>64 chars):', response2);
        
        // Test HGET on large value
        const getResponse2 = module.ccall('redis_command', 'string', ['string'], ['HGET largehash bigfield']);
        console.log('HGET largehash bigfield length:', getResponse2 ? getResponse2.length : 'null');
        
        // Test 3: Multiple operations on same hash
        console.log('\n3. Testing multiple operations on same hash:');
        for (let i = 1; i <= 5; i++) {
            const cmd = `HSET testhash field${i} value${i}`;
            const resp = module.ccall('redis_command', 'string', ['string'], [cmd]);
            console.log(`${cmd}:`, resp);
        }
        
        // Test HLEN
        const hlenResponse = module.ccall('redis_command', 'string', ['string'], ['HLEN testhash']);
        console.log('HLEN testhash:', hlenResponse);
        
        // Test 4: Configuration verification
        console.log('\n4. Testing configuration:');
        const configResponse = module.ccall('redis_config_get_proto_max_bulk_len', 'string', [], []);
        console.log('Configuration test result:', configResponse);
        
        console.log('\n✅ All hash operations completed successfully!');
        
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