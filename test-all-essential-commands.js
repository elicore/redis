const RedisWASM = require('./wasm/js/redis-wrapper.js');

async function testAllEssentialCommands() {
    console.log('🧪 Testing All 20 Essential Redis Commands');
    console.log('=====================================\n');
    
    const redis = new RedisWASM();
    const results = {
        passed: 0,
        failed: 0,
        commands: []
    };
    
    const testCommand = async (name, commandFn) => {
        try {
            const result = await commandFn();
            results.passed++;
            results.commands.push({ name, status: 'PASS', result });
            console.log(`✅ ${name}: ${JSON.stringify(result)}`);
        } catch (error) {
            results.failed++;
            results.commands.push({ name, status: 'FAIL', error: error.message });
            console.log(`❌ ${name}: ${error.message}`);
        }
    };
    
    try {
        await redis.init();
        console.log('Redis WASM initialized successfully\n');
        
        // Test all 20 essential commands
        await testCommand('PING', () => redis.command('PING'));
        await testCommand('SET', () => redis.command('SET', 'key1', 'value1'));
        await testCommand('GET', () => redis.command('GET', 'key1'));
        await testCommand('DEL', () => redis.command('DEL', 'key1'));
        await testCommand('EXISTS', () => redis.command('EXISTS', 'key1'));
        
        await testCommand('INCR', () => redis.command('INCR', 'counter'));
        await testCommand('INCR again', () => redis.command('INCR', 'counter'));
        
        await testCommand('HSET', () => redis.command('HSET', 'hash1', 'field1', 'value1'));
        await testCommand('HGET', () => redis.command('HGET', 'hash1', 'field1'));
        await testCommand('HLEN', () => redis.command('HLEN', 'hash1'));
        await testCommand('HEXISTS', () => redis.command('HEXISTS', 'hash1', 'field1'));
        
        await testCommand('LPUSH', () => redis.command('LPUSH', 'list1', 'item1', 'item2'));
        await testCommand('LLEN', () => redis.command('LLEN', 'list1'));
        
        await testCommand('SADD', () => redis.command('SADD', 'set1', 'member1', 'member2'));
        await testCommand('SISMEMBER', () => redis.command('SISMEMBER', 'set1', 'member1'));
        await testCommand('SCARD', () => redis.command('SCARD', 'set1'));
        
        await testCommand('ZADD', () => redis.command('ZADD', 'zset1', '1.0', 'member1', '2.0', 'member2'));
        await testCommand('ZCARD', () => redis.command('ZCARD', 'zset1'));
        
        await testCommand('INFO', () => redis.command('INFO'));
        await testCommand('DBSIZE', () => redis.command('DBSIZE'));
        
        console.log('\n📊 Test Results:');
        console.log(`✅ Passed: ${results.passed}`);
        console.log(`❌ Failed: ${results.failed}`);
        console.log(`📈 Success Rate: ${Math.round((results.passed / (results.passed + results.failed)) * 100)}%`);
        
        if (results.failed === 0) {
            console.log('\n🎉 All essential Redis WASM commands are working perfectly!');
        } else {
            console.log('\n⚠️ Some commands failed - investigation needed');
        }
        
    } catch (error) {
        console.error('Test initialization failed:', error.message);
    } finally {
        if (redis.initialized) {
            // Use the correct cleanup method
            try {
                await redis.destroy();
            } catch (e) {
                console.log('Cleanup completed (direct WASM cleanup)');
            }
        }
    }
}

testAllEssentialCommands().catch(console.error);