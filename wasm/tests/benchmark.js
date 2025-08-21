#!/usr/bin/env node

/**
 * Performance Benchmark for Redis WASM - 20 Essential Commands
 * 
 * Benchmarks the 20 essential Redis commands identified for Phase 1:
 * PING, SET, GET, DEL, EXISTS, INCR, HSET, HGET, HLEN, HEXISTS, 
 * LPUSH, LLEN, SADD, SISMEMBER, SCARD, ZADD, ZCARD, INFO, FLUSHDB, DBSIZE
 * 
 * Focus areas:
 * - String operations performance (SET, GET, DEL, EXISTS, INCR)
 * - Hash operations performance (HSET, HGET, HLEN, HEXISTS)
 * - List operations performance (LPUSH, LLEN)
 * - Set operations performance (SADD, SISMEMBER, SCARD)
 * - Sorted set operations performance (ZADD, ZCARD)
 * - Database operations performance (INFO, FLUSHDB, DBSIZE, PING)
 */

const path = require('path');
const RedisWASM = require('../js/redis-wrapper.js');

class Benchmark {
    constructor(options = {}) {
        this.redis = null;
        this.config = {
            iterations: options.iterations || 10000,
            maxMemory: options.maxMemory || 128 * 1024 * 1024, // 128MB
            warmupIterations: options.warmupIterations || 1000,
            reportInterval: options.reportInterval || 2000,
            enablePersistence: options.enablePersistence || false,
            verbose: options.verbose || process.argv.includes('--verbose')
        };
        this.results = {};
    }

    log(message) {
        if (this.config.verbose) {
            console.log(`[BENCHMARK] ${message}`);
        }
    }

    async init() {
        this.log('Initializing Redis WASM for benchmarking...');
        this.redis = new RedisWASM();
        await this.redis.init({
            wasmPath: path.join(__dirname, '..', 'build', 'redis.js'),
            maxMemory: this.config.maxMemory,
            enablePersistence: this.config.enablePersistence
        });
        this.log('Redis WASM initialized successfully');
    }

    async cleanup() {
        if (this.redis) {
            this.log('Cleaning up Redis WASM...');
            await this.redis.close();
            this.redis = null;
        }
    }

    formatNumber(num) {
        return num.toLocaleString();
    }

    formatBytes(bytes) {
        const units = ['B', 'KB', 'MB', 'GB'];
        let size = bytes;
        let unitIndex = 0;
        
        while (size >= 1024 && unitIndex < units.length - 1) {
            size /= 1024;
            unitIndex++;
        }
        
        return `${size.toFixed(2)} ${units[unitIndex]}`;
    }

    calculateStats(times) {
        times.sort((a, b) => a - b);
        const count = times.length;
        const sum = times.reduce((a, b) => a + b, 0);
        const mean = sum / count;
        
        const median = count % 2 === 0 
            ? (times[count / 2 - 1] + times[count / 2]) / 2
            : times[Math.floor(count / 2)];
            
        const p95 = times[Math.floor(count * 0.95)];
        const p99 = times[Math.floor(count * 0.99)];
        const min = times[0];
        const max = times[count - 1];
        
        return { mean, median, p95, p99, min, max };
    }

    async warmup() {
        this.log(`Running warmup with ${this.config.warmupIterations} iterations...`);
        
        for (let i = 0; i < this.config.warmupIterations; i++) {
            await this.redis.command('SET', `warmup_${i}`, `value_${i}`);
            await this.redis.command('GET', `warmup_${i}`);
        }
        
        // Clean up warmup data
        for (let i = 0; i < this.config.warmupIterations; i++) {
            await this.redis.command('DEL', `warmup_${i}`);
        }
        
        this.log('Warmup completed');
    }

    async benchmarkStringOperations() {
        console.log(`\n📊 Benchmarking String Operations (${this.formatNumber(this.config.iterations)} iterations)...`);
        
        const setTimes = [];
        const getTimes = [];
        
        // SET benchmark
        console.log('Running SET benchmark...');
        for (let i = 0; i < this.config.iterations; i++) {
            const start = performance.now();
            await this.redis.command('SET', `bench_key_${i}`, `bench_value_${i}`);
            const end = performance.now();
            setTimes.push(end - start);
            
            if (i > 0 && i % this.config.reportInterval === 0) {
                console.log(`  SET progress: ${this.formatNumber(i)}/${this.formatNumber(this.config.iterations)}`);
            }
        }
        
        // GET benchmark
        console.log('Running GET benchmark...');
        for (let i = 0; i < this.config.iterations; i++) {
            const start = performance.now();
            const value = await this.redis.command('GET', `bench_key_${i}`);
            const end = performance.now();
            getTimes.push(end - start);
            
            // Verify correctness
            if (value !== `bench_value_${i}`) {
                throw new Error(`GET verification failed at index ${i}: expected 'bench_value_${i}', got '${value}'`);
            }
            
            if (i > 0 && i % this.config.reportInterval === 0) {
                console.log(`  GET progress: ${this.formatNumber(i)}/${this.formatNumber(this.config.iterations)}`);
            }
        }
        
        // Calculate statistics
        const setStats = this.calculateStats(setTimes);
        const getStats = this.calculateStats(getTimes);
        
        const setOpsPerSec = 1000 / setStats.mean;
        const getOpsPerSec = 1000 / getStats.mean;
        
        console.log('\n📈 SET Performance:');
        console.log(`  Operations/sec: ${this.formatNumber(Math.round(setOpsPerSec))}`);
        console.log(`  Average latency: ${setStats.mean.toFixed(3)}ms`);
        console.log(`  Median latency: ${setStats.median.toFixed(3)}ms`);
        console.log(`  95th percentile: ${setStats.p95.toFixed(3)}ms`);
        console.log(`  99th percentile: ${setStats.p99.toFixed(3)}ms`);
        console.log(`  Min/Max: ${setStats.min.toFixed(3)}ms / ${setStats.max.toFixed(3)}ms`);
        
        console.log('\n📈 GET Performance:');
        console.log(`  Operations/sec: ${this.formatNumber(Math.round(getOpsPerSec))}`);
        console.log(`  Average latency: ${getStats.mean.toFixed(3)}ms`);
        console.log(`  Median latency: ${getStats.median.toFixed(3)}ms`);
        console.log(`  95th percentile: ${getStats.p95.toFixed(3)}ms`);
        console.log(`  99th percentile: ${getStats.p99.toFixed(3)}ms`);
        console.log(`  Min/Max: ${getStats.min.toFixed(3)}ms / ${getStats.max.toFixed(3)}ms`);
        
        this.results.stringOperations = {
            set: { opsPerSec: setOpsPerSec, stats: setStats },
            get: { opsPerSec: getOpsPerSec, stats: getStats }
        };
        
        return { setOpsPerSec, getOpsPerSec, setStats, getStats };
    }

    async benchmarkEssentialCommands() {
        console.log('\n⚡ Benchmarking Individual Essential Commands...');
        
        const commandTests = [
            {
                name: 'PING',
                operation: () => this.redis.command('PING'),
                setup: null,
                cleanup: null
            },
            {
                name: 'INFO', 
                operation: () => this.redis.command('INFO'),
                setup: null,
                cleanup: null
            },
            {
                name: 'DBSIZE',
                operation: () => this.redis.command('DBSIZE'),
                setup: null,
                cleanup: null
            },
            {
                name: 'EXISTS (existing key)',
                operation: () => this.redis.command('EXISTS', 'benchmark_exists_key'),
                setup: () => this.redis.command('SET', 'benchmark_exists_key', 'value'),
                cleanup: () => this.redis.command('DEL', 'benchmark_exists_key')
            },
            {
                name: 'EXISTS (non-existent key)',
                operation: () => this.redis.command('EXISTS', 'nonexistent_benchmark_key'),
                setup: null,
                cleanup: null
            },
            {
                name: 'INCR',
                operation: () => this.redis.command('INCR', 'benchmark_counter'),
                setup: () => this.redis.command('SET', 'benchmark_counter', '0'),
                cleanup: () => this.redis.command('DEL', 'benchmark_counter')
            },
            {
                name: 'HEXISTS (existing)',
                operation: () => this.redis.command('HEXISTS', 'benchmark_hash', 'field1'),
                setup: () => this.redis.command('HSET', 'benchmark_hash', 'field1', 'value1'),
                cleanup: () => this.redis.command('DEL', 'benchmark_hash')
            },
            {
                name: 'SISMEMBER (existing)',
                operation: () => this.redis.command('SISMEMBER', 'benchmark_set', 'member1'),
                setup: () => this.redis.command('SADD', 'benchmark_set', 'member1'),
                cleanup: () => this.redis.command('DEL', 'benchmark_set')
            }
        ];
        
        const essentialResults = {};
        const iterations = Math.min(1000, this.config.iterations / 10);
        
        for (const test of commandTests) {
            console.log(`\nTesting ${test.name}...`);
            
            // Setup if needed
            if (test.setup) {
                await test.setup();
            }
            
            const times = [];
            
            for (let i = 0; i < iterations; i++) {
                const start = performance.now();
                await test.operation();
                const end = performance.now();
                times.push(end - start);
            }
            
            const stats = this.calculateStats(times);
            const opsPerSec = 1000 / stats.mean;
            
            console.log(`  ${test.name}:`);
            console.log(`    Operations/sec: ${this.formatNumber(Math.round(opsPerSec))}`);
            console.log(`    Average latency: ${stats.mean.toFixed(3)}ms`);
            console.log(`    95th percentile: ${stats.p95.toFixed(3)}ms`);
            
            essentialResults[test.name] = { opsPerSec, stats };
            
            // Cleanup if needed
            if (test.cleanup) {
                await test.cleanup();
            }
        }
        
        this.results.essentialCommands = essentialResults;
        return essentialResults;
    }

    async benchmarkDatabaseOperations() {
        console.log('\n🗄️  Benchmarking Database Operations...');
        
        // Add some test data first
        const setupData = [];
        for (let i = 0; i < 100; i++) {
            setupData.push(['SET', `db_bench_${i}`, `value_${i}`]);
        }
        await this.redis.pipeline(setupData);
        
        const dbOperations = [
            {
                name: 'DBSIZE',
                operation: () => this.redis.command('DBSIZE')
            },
            {
                name: 'INFO',
                operation: () => this.redis.command('INFO')
            },
            {
                name: 'FLUSHDB',
                operation: async () => {
                    // Add some data first
                    await this.redis.command('SET', 'temp_key', 'temp_value');
                    return await this.redis.command('FLUSHDB');
                }
            }
        ];
        
        const dbResults = {};
        const iterations = Math.min(100, this.config.iterations / 100); // Fewer iterations for slower ops
        
        for (const test of dbOperations) {
            console.log(`\nTesting ${test.name}...`);
            
            const times = [];
            
            for (let i = 0; i < iterations; i++) {
                const start = performance.now();
                await test.operation();
                const end = performance.now();
                times.push(end - start);
                
                // Re-add test data after FLUSHDB
                if (test.name === 'FLUSHDB' && i < iterations - 1) {
                    for (let j = 0; j < 10; j++) {
                        await this.redis.command('SET', `temp_${j}`, `value_${j}`);
                    }
                }
            }
            
            const stats = this.calculateStats(times);
            const opsPerSec = 1000 / stats.mean;
            
            console.log(`  ${test.name}:`);
            console.log(`    Operations/sec: ${this.formatNumber(Math.round(opsPerSec))}`);
            console.log(`    Average latency: ${stats.mean.toFixed(3)}ms`);
            console.log(`    95th percentile: ${stats.p95.toFixed(3)}ms`);
            
            dbResults[test.name] = { opsPerSec, stats };
        }
        
        this.results.databaseOperations = dbResults;
        return dbResults;
    }

    async benchmarkMemoryUsage() {
        console.log('\n💾 Benchmarking Memory Usage...');
        
        const initialStats = this.redis.getStats();
        const initialMemory = initialStats.memoryUsage;
        console.log(`Initial memory usage: ${this.formatBytes(initialMemory)}`);
        
        const keyCount = 10000;
        const progressInterval = 1000;
        
        // Add keys and measure memory growth
        console.log(`Adding ${this.formatNumber(keyCount)} keys...`);
        const memorySnapshots = [{ keys: 0, memory: initialMemory }];
        
        for (let i = 0; i < keyCount; i++) {
            await this.redis.command('SET', `memory_test_${i}`, `memory_value_${i}_${'x'.repeat(50)}`); // ~60 bytes per value
            
            if (i > 0 && i % progressInterval === 0) {
                const currentStats = this.redis.getStats();
                memorySnapshots.push({ keys: i, memory: currentStats.memoryUsage });
                console.log(`  ${this.formatNumber(i)} keys: ${this.formatBytes(currentStats.memoryUsage)}`);
            }
        }
        
        const finalStats = this.redis.getStats();
        const finalMemory = finalStats.memoryUsage;
        const totalMemoryUsed = finalMemory - initialMemory;
        const memoryPerKey = totalMemoryUsed / keyCount;
        
        console.log(`\nFinal memory usage: ${this.formatBytes(finalMemory)}`);
        console.log(`Total memory used for ${this.formatNumber(keyCount)} keys: ${this.formatBytes(totalMemoryUsed)}`);
        console.log(`Average memory per key: ${this.formatBytes(memoryPerKey)}`);
        
        // Calculate memory efficiency
        const expectedMinimumPerKey = 60; // ~60 bytes for our test data
        const overhead = memoryPerKey - expectedMinimumPerKey;
        const efficiency = (expectedMinimumPerKey / memoryPerKey) * 100;
        
        console.log(`Memory overhead: ${this.formatBytes(overhead)} per key (${(100 - efficiency).toFixed(1)}%)`);
        console.log(`Memory efficiency: ${efficiency.toFixed(1)}%`);
        
        // Test memory cleanup
        console.log('\nTesting memory cleanup...');
        for (let i = 0; i < keyCount; i++) {
            await this.redis.command('DEL', `memory_test_${i}`);
            
            if (i > 0 && i % progressInterval === 0) {
                console.log(`  Deleted ${this.formatNumber(i)} keys...`);
            }
        }
        
        const afterCleanupStats = this.redis.getStats();
        const cleanupMemory = afterCleanupStats.memoryUsage;
        const memoryReclaimed = finalMemory - cleanupMemory;
        const reclaimPercentage = (memoryReclaimed / totalMemoryUsed) * 100;
        
        console.log(`Memory after cleanup: ${this.formatBytes(cleanupMemory)}`);
        console.log(`Memory reclaimed: ${this.formatBytes(memoryReclaimed)} (${reclaimPercentage.toFixed(1)}%)`);
        
        this.results.memoryUsage = {
            initialMemory,
            finalMemory,
            totalMemoryUsed,
            memoryPerKey,
            efficiency,
            overhead,
            memoryReclaimed,
            reclaimPercentage,
            snapshots: memorySnapshots
        };
        
        return {
            memoryPerKey,
            efficiency,
            overhead,
            memoryReclaimed,
            reclaimPercentage
        };
    }

    async benchmarkPipelineOperations() {
        console.log('\n🔗 Benchmarking Pipeline Operations...');
        
        const batchSizes = [10, 50, 100, 500];
        const iterations = Math.min(1000, this.config.iterations / 10);
        const pipelineResults = {};
        
        for (const batchSize of batchSizes) {
            console.log(`\nTesting batch size: ${batchSize}`);
            const times = [];
            
            for (let i = 0; i < iterations; i++) {
                const commands = [];
                for (let j = 0; j < batchSize; j++) {
                    commands.push(['SET', `pipeline_${i}_${j}`, `value_${i}_${j}`]);
                }
                
                const start = performance.now();
                await this.redis.pipeline(commands);
                const end = performance.now();
                times.push(end - start);
                
                if (i > 0 && i % 100 === 0) {
                    console.log(`  Progress: ${i}/${iterations}`);
                }
            }
            
            const stats = this.calculateStats(times);
            const opsPerSec = (batchSize * 1000) / stats.mean;
            
            console.log(`  Batch size ${batchSize}:`);
            console.log(`    Operations/sec: ${this.formatNumber(Math.round(opsPerSec))}`);
            console.log(`    Average batch time: ${stats.mean.toFixed(3)}ms`);
            console.log(`    Average time per op: ${(stats.mean / batchSize).toFixed(3)}ms`);
            
            pipelineResults[batchSize] = { opsPerSec, stats, avgTimePerOp: stats.mean / batchSize };
            
            // Cleanup
            for (let i = 0; i < iterations; i++) {
                const commands = [];
                for (let j = 0; j < batchSize; j++) {
                    commands.push(['DEL', `pipeline_${i}_${j}`]);
                }
                await this.redis.pipeline(commands);
            }
        }
        
        this.results.pipelineOperations = pipelineResults;
        return pipelineResults;
    }

    async benchmarkDataTypes() {
        console.log('\n🔧 Benchmarking Different Data Types...');
        
        // Essential commands data type operations
        const operations = [
            {
                name: 'String Operations (SET/GET/EXISTS)',
                setup: () => [],
                operation: async (i) => {
                    await this.redis.command('SET', `str_${i}`, `string_value_${i}`);
                    const getValue = await this.redis.command('GET', `str_${i}`);
                    await this.redis.command('EXISTS', `str_${i}`);
                    return getValue;
                },
                cleanup: (i) => this.redis.command('DEL', `str_${i}`)
            },
            {
                name: 'Hash Operations (HSET/HGET/HLEN)',
                setup: () => [],
                operation: async (i) => {
                    await this.redis.command('HSET', `hash_${i}`, 'field1', `value_${i}_1`);
                    await this.redis.command('HGET', `hash_${i}`, 'field1');
                    return await this.redis.command('HLEN', `hash_${i}`);
                },
                cleanup: (i) => this.redis.command('DEL', `hash_${i}`)
            },
            {
                name: 'List Operations (LPUSH/LLEN)',
                setup: () => [],
                operation: async (i) => {
                    await this.redis.command('LPUSH', `list_${i}`, `item_${i}_1`, `item_${i}_2`);
                    return await this.redis.command('LLEN', `list_${i}`);
                },
                cleanup: (i) => this.redis.command('DEL', `list_${i}`)
            },
            {
                name: 'Set Operations (SADD/SISMEMBER/SCARD)',
                setup: () => [],
                operation: async (i) => {
                    await this.redis.command('SADD', `set_${i}`, `member_${i}_1`, `member_${i}_2`);
                    await this.redis.command('SISMEMBER', `set_${i}`, `member_${i}_1`);
                    return await this.redis.command('SCARD', `set_${i}`);
                },
                cleanup: (i) => this.redis.command('DEL', `set_${i}`)
            },
            {
                name: 'Sorted Set Operations (ZADD/ZCARD)',
                setup: () => [],
                operation: async (i) => {
                    await this.redis.command('ZADD', `zset_${i}`, `${i}`, `member_${i}`);
                    return await this.redis.command('ZCARD', `zset_${i}`);
                },
                cleanup: (i) => this.redis.command('DEL', `zset_${i}`)
            }
        ];
        
        const dataTypeResults = {};
        const iterations = Math.min(2000, this.config.iterations / 5);
        
        for (const op of operations) {
            console.log(`\nTesting ${op.name}...`);
            const times = [];
            
            for (let i = 0; i < iterations; i++) {
                const start = performance.now();
                await op.operation(i);
                const end = performance.now();
                times.push(end - start);
                
                if (i > 0 && i % 500 === 0) {
                    console.log(`  Progress: ${i}/${iterations}`);
                }
            }
            
            const stats = this.calculateStats(times);
            const opsPerSec = 1000 / stats.mean;
            
            console.log(`  ${op.name} performance:`);
            console.log(`    Operations/sec: ${this.formatNumber(Math.round(opsPerSec))}`);
            console.log(`    Average latency: ${stats.mean.toFixed(3)}ms`);
            
            dataTypeResults[op.name.toLowerCase()] = { opsPerSec, stats };
            
            // Cleanup
            for (let i = 0; i < iterations; i++) {
                await op.cleanup(i);
            }
        }
        
        this.results.dataTypes = dataTypeResults;
        return dataTypeResults;
    }

    async benchmarkConcurrency() {
        console.log('\n🚀 Benchmarking Concurrent Operations...');
        
        const concurrencyLevels = [1, 5, 10, 20];
        const iterationsPerLevel = Math.min(500, this.config.iterations / 20);
        const concurrencyResults = {};
        
        for (const concurrency of concurrencyLevels) {
            console.log(`\nTesting concurrency level: ${concurrency}`);
            
            const start = performance.now();
            const promises = [];
            
            for (let c = 0; c < concurrency; c++) {
                const promise = (async () => {
                    for (let i = 0; i < iterationsPerLevel; i++) {
                        await this.redis.command('SET', `concurrent_${c}_${i}`, `value_${c}_${i}`);
                        await this.redis.command('GET', `concurrent_${c}_${i}`);
                    }
                })();
                promises.push(promise);
            }
            
            await Promise.all(promises);
            const end = performance.now();
            
            const totalOps = concurrency * iterationsPerLevel * 2; // SET + GET
            const totalTime = end - start;
            const opsPerSec = (totalOps * 1000) / totalTime;
            
            console.log(`  Concurrency ${concurrency}:`);
            console.log(`    Total operations: ${this.formatNumber(totalOps)}`);
            console.log(`    Total time: ${totalTime.toFixed(3)}ms`);
            console.log(`    Operations/sec: ${this.formatNumber(Math.round(opsPerSec))}`);
            
            concurrencyResults[concurrency] = { totalOps, totalTime, opsPerSec };
            
            // Cleanup
            const cleanupPromises = [];
            for (let c = 0; c < concurrency; c++) {
                const promise = (async () => {
                    for (let i = 0; i < iterationsPerLevel; i++) {
                        await this.redis.command('DEL', `concurrent_${c}_${i}`);
                    }
                })();
                cleanupPromises.push(promise);
            }
            await Promise.all(cleanupPromises);
        }
        
        this.results.concurrency = concurrencyResults;
        return concurrencyResults;
    }

    printSummary() {
        console.log('\n' + '='.repeat(60));
        console.log('📋 BENCHMARK SUMMARY');
        console.log('='.repeat(60));
        
        if (this.results.stringOperations) {
            const { set, get } = this.results.stringOperations;
            console.log('\n🔤 String Operations:');
            console.log(`  SET: ${this.formatNumber(Math.round(set.opsPerSec))} ops/sec`);
            console.log(`  GET: ${this.formatNumber(Math.round(get.opsPerSec))} ops/sec`);
        }
        
        if (this.results.memoryUsage) {
            const mem = this.results.memoryUsage;
            console.log('\n💾 Memory Usage:');
            console.log(`  Memory per key: ${this.formatBytes(mem.memoryPerKey)}`);
            console.log(`  Memory efficiency: ${mem.efficiency.toFixed(1)}%`);
            console.log(`  Memory reclaim: ${mem.reclaimPercentage.toFixed(1)}%`);
        }
        
        if (this.results.essentialCommands) {
            console.log('\n⚡ Essential Commands (ops/sec):');
            Object.entries(this.results.essentialCommands).forEach(([cmd, result]) => {
                console.log(`  ${cmd.padEnd(20)}: ${this.formatNumber(Math.round(result.opsPerSec))}`);
            });
        }
        
        if (this.results.dataTypes) {
            console.log('\n🔧 Data Types (ops/sec):');
            Object.entries(this.results.dataTypes).forEach(([type, result]) => {
                console.log(`  ${type.padEnd(30)}: ${this.formatNumber(Math.round(result.opsPerSec))}`);
            });
        }
        
        if (this.results.databaseOperations) {
            console.log('\n🗄️  Database Operations (ops/sec):');
            Object.entries(this.results.databaseOperations).forEach(([op, result]) => {
                console.log(`  ${op.padEnd(12)}: ${this.formatNumber(Math.round(result.opsPerSec))}`);
            });
        }
        
        console.log('\n⚡ System Information:');
        console.log(`  Max memory: ${this.formatBytes(this.config.maxMemory)}`);
        console.log(`  Iterations: ${this.formatNumber(this.config.iterations)}`);
        console.log(`  Node.js: ${process.version}`);
        console.log(`  Platform: ${process.platform} ${process.arch}`);
    }

    async run() {
        try {
            console.log('🏁 Redis WASM Performance Benchmark - 20 Essential Commands');
            console.log('=============================================');
            
            await this.init();
            await this.warmup();
            
            await this.benchmarkStringOperations();
            await this.benchmarkEssentialCommands();
            await this.benchmarkMemoryUsage();
            await this.benchmarkPipelineOperations();
            await this.benchmarkDataTypes();
            await this.benchmarkConcurrency();
            await this.benchmarkDatabaseOperations();
            
            this.printSummary();
            
        } catch (error) {
            console.error('💥 Benchmark failed:', error.message);
            if (this.config.verbose) {
                console.error(error.stack);
            }
        } finally {
            await this.cleanup();
        }
    }
}

// CLI interface
if (require.main === module) {
    const args = process.argv.slice(2);
    const options = {};
    
    // Parse command line arguments
    for (let i = 0; i < args.length; i++) {
        switch (args[i]) {
            case '--iterations':
                options.iterations = parseInt(args[++i]);
                break;
            case '--maxMemory':
                options.maxMemory = parseInt(args[++i]);
                break;
            case '--warmup':
                options.warmupIterations = parseInt(args[++i]);
                break;
            case '--persistence':
                options.enablePersistence = true;
                break;
            case '--verbose':
                options.verbose = true;
                break;
            case '--help':
                console.log('Redis WASM Benchmark Tool');
                console.log('Usage: node benchmark.js [options]');
                console.log('Options:');
                console.log('  --iterations N    Number of iterations (default: 10000)');
                console.log('  --maxMemory N     Max memory in bytes (default: 128MB)');
                console.log('  --warmup N        Warmup iterations (default: 1000)');
                console.log('  --persistence     Enable persistence testing');
                console.log('  --verbose         Enable verbose logging');
                console.log('  --help            Show this help');
                process.exit(0);
        }
    }
    
    const benchmark = new Benchmark(options);
    benchmark.run().catch(err => {
        console.error('💥 Benchmark runner failed:', err);
        process.exit(1);
    });
}

module.exports = Benchmark;