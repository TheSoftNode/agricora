# AGRICORA Smart Contracts

Production-ready smart contracts for the AGRICORA autonomous yield harvesting system on Somnia network.

## Architecture

### Core Contracts
- **AgentFactory.sol**: Factory for deploying user-owned AgricoraAgent contracts
- **AgricoraAgent.sol**: User vault with autonomous execution logic and risk management
- **RiskRegistry.sol**: Protocol risk scoring and approval system

### Execution Modules
- **LendingModule.sol**: Handles deposits/withdrawals to lending protocols
- **DexModule.sol**: Manages token swaps with slippage protection
- **LiquidityModule.sol**: Manages LP provision and staking operations

## Setup

```bash
cd contracts
npm install
```

## Configuration

1. Copy `.env.example` to `.env`
2. Add your private key: `PRIVATE_KEY=0x...`
3. Configure Somnia RPC (defaults provided)

## Deployment

```bash
npm run compile
npm run deploy
```

Deployment will:
1. Deploy RiskRegistry
2. Deploy AgentFactory
3. Deploy execution modules
4. Output all contract addresses

## Verify Contracts

```bash
npm run verify
```

## Network Details

### Somnia Testnet
- Chain ID: 50311
- RPC: https://dream-rpc.somnia.network
- Explorer: https://explorer-testnet.somnia.network

### Somnia Mainnet
- Chain ID: 50303
- RPC: https://rpc.somnia.network

## Security Features

- ✅ ReentrancyGuard on all state-changing functions
- ✅ Owner-only access controls
- ✅ Emergency pause functionality
- ✅ Risk score validation
- ✅ Slippage protection on swaps
- ✅ Module-based execution validation
- ✅ Protocol approval system

## Contract Interactions

### Deploy an Agent
```typescript
const config = {
  riskProfile: 1, // 0=Conservative, 1=Balanced, 2=Aggressive
  maxSinglePoolPercentage: 25,
  minAPYThreshold: ethers.parseUnits("5", 16), // 5%
  allowVolatileAssets: true,
  rebalanceThreshold: ethers.parseUnits("2", 16) // 2%
};

const tx = await agentFactory.deployAgent(config);
const receipt = await tx.wait();
// Extract agent address from AgentDeployed event
```

### Execute Strategy
```typescript
const agent = await ethers.getContractAt("AgricoraAgent", agentAddress);

// Via direct execution
await agent.execute(protocolAddress, calldata);

// Via module
await agent.executeViaModule(moduleAddress, protocolAddress, calldata);
```

## License

MIT
