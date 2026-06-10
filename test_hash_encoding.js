const moduleExports = require('./wasm/build/redis.js');
const ModuleFactory = moduleExports.default || moduleExports;

const timeout = setTimeout(() => {
    console.error('Timeout after 5 seconds');
    process.exit(1);
}, 5000);

const modulePromise = ModuleFactory();

modulePromise.then((module) => {
    console.log('=== Testing Hash Object Encoding Issue ===');
    
    try {
        // Initialize Redis
        const initResult = module.ccall('redis_init', 'number', [], []);
        console.log(`Redis init result: ${initResult}`);
        
        console.log('\n--- Test: Hash operations ---');
        
        // Test HSET - this should create a hash object
        console.log('1. HSET user:1 name "Alice"');
        const hsetResult1 = module.ccall('redis_command', 'string', ['string'], ['HSET user:1 name "Alice"']);
        console.log(`   Result: ${hsetResult1}`);
        
        // Test HGET
        console.log('2. HGET user:1 name');
        const hgetResult1 = module.ccall('redis_command', 'string', ['string'], ['HGET user:1 name']);
        console.log(`   Result: ${hgetResult1}`);
        
        // Test adding more fields
        console.log('3. HSET user:1 age "30"');
        const hsetResult2 = module.ccall('redis_command', 'string', ['string'], ['HSET user:1 age "30"']);
        console.log(`   Result: ${hsetResult2}`);
        
        // Test HGET for new field
        console.log('4. HGET user:1 age');
        const hgetResult2 = module.ccall('redis_command', 'string', ['string'], ['HGET user:1 age']);
        console.log(`   Result: ${hgetResult2}`);
        
        // Test HGETALL to see all fields
        console.log('5. HGETALL user:1');
        const hgetallResult = module.ccall('redis_command', 'string', ['string'], ['HGETALL user:1']);
        console.log(`   Result: ${hgetallResult}`);
        
        // Test multiple field HSET
        console.log('6. HSET user:1 city "New York" country "USA"');
        const hsetResult3 = module.ccall('redis_command', 'string', ['string'], ['HSET user:1 city "New York" country "USA"']);
        console.log(`   Result: ${hsetResult3}`);
        
        // Test HGETALL again
        console.log('7. HGETALL user:1');
        const hgetallResult2 = module.ccall('redis_command', 'string', ['string'], ['HGETALL user:1']);
        console.log(`   Result: ${hgetallResult2}`);
        
        console.log('\n✅ Hash tests completed!');
        
        clearTimeout(timeout);
        process.exit(0);
        
    } catch (error) {
        console.error("❌ Error during execution:", error);
        console.error("❌ This error might be related to the hash encoding corruption issue!");
        clearTimeout(timeout);
        process.exit(1);
    }
}).catch((error) => {
    console.error('❌ Module promise rejected:', error);
    clearTimeout(timeout);
    process.exit(1);
});