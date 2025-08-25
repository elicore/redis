const RedisWASM = require('./wasm/js/redis-wrapper.js');

async function testSingleCommand(cmdName, ...args) {
    console.log(`Testing single command: ${cmdName} ${args.join(' ')}`);
    
    const redis = new RedisWASM();
    
    try {
        await redis.init();
        const result = await redis.command(cmdName, ...args);
        console.log(`✅ ${cmdName}: ${JSON.stringify(result)} (type: ${typeof result})`);
        return true;
    } catch (error) {
        console.log(`❌ ${cmdName}: ${error.message}`);
        return false;
    } finally {
        try {
            await redis.destroy();
        } catch (e) {
            // Cleanup completed
        }
    }
}

async function testMultipleCommands() {
    console.log('🧪 Testing Commands Individually vs Sequential\n');
    
    console.log('=== Testing Individual Commands (Fresh Instance Each Time) ===');
    const individualResults = [];
    
    individualResults.push(await testSingleCommand('PING'));
    individualResults.push(await testSingleCommand('SET', 'key1', 'value1'));
    individualResults.push(await testSingleCommand('GET', 'key1')); // This will fail since key doesn't exist in new instance
    individualResults.push(await testSingleCommand('INCR', 'counter'));
    individualResults.push(await testSingleCommand('HSET', 'hash1', 'field1', 'value1'));
    
    const individualPassed = individualResults.filter(r => r).length;
    console.log(`\nIndividual tests: ${individualPassed}/${individualResults.length} passed\n`);
    
    console.log('=== Testing Sequential Commands (Same Instance) ===');
    const redis = new RedisWASM();
    let sequentialPassed = 0;
    
    try {
        await redis.init();
        console.log('Redis initialized for sequential tests');
        
        // Test commands one by one in the same instance
        const commands = [
            ['PING'],
            ['SET', 'key1', 'value1'],
            ['GET', 'key1'],
            ['INCR', 'counter'],
            ['HSET', 'hash1', 'field1', 'value1']
        ];
        
        for (const [cmd, ...args] of commands) {
            try {
                const result = await redis.command(cmd, ...args);
                console.log(`✅ ${cmd}: ${JSON.stringify(result)}`);
                sequentialPassed++;
            } catch (error) {
                console.log(`❌ ${cmd}: ${error.message}`);
                break; // Stop on first failure to see where it breaks
            }
        }
        
    } catch (error) {
        console.log(`❌ Sequential test initialization failed: ${error.message}`);
    } finally {
        try {
            await redis.destroy();
        } catch (e) {
            // Cleanup completed
        }
    }
    
    console.log(`\nSequential tests: ${sequentialPassed}/5 passed`);
    
    console.log('\n📊 Analysis:');
    if (individualPassed > sequentialPassed) {
        console.log('❗ Issue detected: Commands work individually but fail in sequence');
        console.log('   This suggests a memory management issue between commands');
    } else {
        console.log('✅ Commands have consistent behavior individual vs sequential');
    }
}

testMultipleCommands().catch(console.error);