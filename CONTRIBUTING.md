# Contributing to Xypher

Thank you for your interest in contributing to Xypher! This project aims to build a secure, decentralized messaging platform with strong privacy guarantees.

## 🎯 Project Vision

Xypher is building the future of private communication - where users own their keys, control their data, and don't need to trust a central authority to keep their conversations private.

## 🚀 Current Status

**Phase 1 (MVP):** ✅ Complete
- End-to-end encryption with Double Ratchet
- 1:1 messaging over WebSocket relay
- Browser-based web app

**Phase 2:** 🔄 In Progress
- P2P networking with Waku protocol
- Group messaging
- Metadata protection

See `docs/Phases.md` for the full roadmap.

## 🤝 How to Contribute

### Areas We Need Help

1. **Cryptography Review**
   - Review Double Ratchet implementation
   - Security audit of key management
   - Test vector validation

2. **P2P Networking**
   - Waku protocol integration
   - libp2p experience
   - DHT and peer discovery

3. **Privacy & Metadata Protection**
   - Tor integration
   - Sealed sender implementation
   - Traffic analysis mitigation

4. **Mobile Development**
   - React Native implementation
   - Native crypto module bindings
   - Platform-specific optimizations

5. **UI/UX Design**
   - Accessibility improvements
   - Design system consistency
   - User research

6. **Documentation**
   - Architecture documentation
   - API documentation
   - User guides

### Getting Started

1. **Fork and clone the repository**
   ```bash
   git clone https://github.com/your-username/Xypher.git
   cd Xypher
   ```

2. **Install dependencies**
   ```bash
   npm install
   ```

3. **Start development servers**
   ```bash
   # Terminal 1: Relay server
   cd relay-server
   npm run dev

   # Terminal 2: Web app
   cd apps/web
   npm run dev
   ```

4. **Read the documentation**
   - `CLAUDE.md` - Project instructions and conventions
   - `docs/PRD.md` - Product requirements
   - `docs/TRD.md` - Technical requirements
   - `docs/Architecture.md` - System architecture
   - `docs/rules.md` - Coding and security rules

### Pull Request Process

1. **Create a feature branch**
   ```bash
   git checkout -b feature/your-feature-name
   ```

2. **Follow coding conventions**
   - TypeScript strict mode
   - No plaintext logging of keys or messages
   - Follow existing patterns in `docs/rules.md`

3. **Write tests**
   - Unit tests for crypto functions
   - Integration tests for message flow
   - See existing tests for examples

4. **Commit with clear messages**
   ```bash
   git commit -m "Add feature: brief description
   
   Longer explanation of what changed and why.
   
   Fixes #issue-number"
   ```

5. **Push and create PR**
   ```bash
   git push origin feature/your-feature-name
   ```
   Then open a pull request on GitHub

### Code Review Checklist

- [ ] No security vulnerabilities introduced
- [ ] No plaintext logging of sensitive data
- [ ] Tests pass locally
- [ ] Code follows project conventions
- [ ] Documentation updated if needed
- [ ] No breaking changes (or clearly documented)

## ⚠️ Security Guidelines

**CRITICAL RULES:**

1. **Never log sensitive data**
   - No private keys, encryption keys, or message content in logs
   - Use redacted logs: `[REDACTED]` for sensitive values

2. **Never write custom crypto primitives**
   - Use TweetNaCl/libsodium only
   - Only compose existing primitives, never create new ones

3. **Private keys never leave the device**
   - No network transmission of raw keys
   - No crash reporting with key material

4. **Report security issues privately**
   - Email: [your-security-email]
   - Don't open public issues for vulnerabilities
   - We'll coordinate disclosure responsibly

## 📝 Commit Message Format

```
<type>: <subject>

<body>

<footer>
```

**Types:**
- `feat:` New feature
- `fix:` Bug fix
- `docs:` Documentation changes
- `refactor:` Code refactoring
- `test:` Test additions/changes
- `chore:` Build process, dependencies, etc.
- `security:` Security-related changes

**Example:**
```
feat: Add sealed sender for metadata protection

Implements anonymous sender encryption so relay server
cannot see who is messaging whom. Uses nested encryption
layers with ephemeral keys.

Closes #42
```

## 🐛 Reporting Bugs

**For security vulnerabilities:** Email privately (don't open public issue)

**For other bugs:**

1. Check if issue already exists
2. Include:
   - Clear description
   - Steps to reproduce
   - Expected vs actual behavior
   - Browser/platform details
   - Console errors (redact sensitive data!)

## 💬 Questions?

- Open a GitHub Discussion
- Check existing documentation in `docs/`
- Review closed issues for similar questions

## 📜 License

By contributing, you agree that your contributions will be licensed under the MIT License.

---

**Thank you for helping build the future of private communication! 🔐**
