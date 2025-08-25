const RedisWASM = require('./wasm/js/redis-wrapper.js');

async function testCommands() {
    console.log('Testing commands using the Redis wrapper...');
    
    const redis = new RedisWASM();
    
    try {
        // Initialize Redis
        await redis.init();
        console.log('Redis WASM initialized successfully');
        
        // Test INCR command
        console.log('\n=== Testing INCR command ===');
        const incrResult = await redis.command('INCR', 'counter');
        console.log('INCR result:', incrResult, '(type:', typeof incrResult, ')');
        
        // Test SET command
        console.log('\n=== Testing SET command ===');
        const setResult = await redis.command('SET', 'testkey', 'testvalue');
        console.log('SET result:', setResult, '(type:', typeof setResult, ')');
        
        // Test GET command
        console.log('\n=== Testing GET command ===');
        const getResult = await redis.command('GET', 'testkey');
        console.log('GET result:', getResult, '(type:', typeof getResult, ')');
        
        // Test PING command
        console.log('\n=== Testing PING command ===');
        const pingResult = await redis.command('PING');
        console.log('PING result:', pingResult, '(type:', typeof pingResult, ')');
        
    } catch (error) {
        console.error('Command execution failed:', error.message);
        console.error('Stack:', error.stack);
    } finally {
        // Cleanup
        if (redis.initialized) {
            await redis.cleanup();
            console.log('\nRedis cleanup completed');
        }
    }
}

testCommands().catch(console.error);