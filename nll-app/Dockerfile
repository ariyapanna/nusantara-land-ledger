FROM node:20-alpine

WORKDIR /app

COPY package.json package-lock.json ./
RUN npm ci

COPY hardhat.config.js ./

# Pre-download & cache solc 0.8.20 in its own Docker layer so contract edits compile offline & fast
RUN mkdir -p contracts \
  && echo '// SPDX-License-Identifier: MIT' > contracts/_SolcCache.sol \
  && echo 'pragma solidity ^0.8.20; contract _SolcCache {}' >> contracts/_SolcCache.sol \
  && npx hardhat compile \
  && rm -rf contracts/_SolcCache.sol artifacts cache

COPY contracts ./contracts
COPY scripts ./scripts

# Compile actual smart contracts at image build time
RUN npx hardhat compile

CMD ["npx", "hardhat", "run", "scripts/deploy.js", "--network", "nll"]
