# Contributing to Whale Signal Trader

Thank you for considering contributing! Here's how to get started.

## Development Setup

1. Fork and clone the repository
2. Install dependencies for both services
3. Set up development environment

```bash
# OCR Service
cd ocr-service
python -m venv venv
source venv/bin/activate
pip install -r requirements.txt
pip install pytest pytest-cov flake8

# Trading Bot
cd trading-bot
npm install
```

## Code Standards

### Python (OCR Service)

- Follow PEP 8 style guide
- Use type hints where possible
- Write docstrings for all functions
- Max line length: 88 characters (Black formatter)
- Run linter: `flake8 src/`
- Format code: `black src/`

### TypeScript (Trading Bot)

- Follow ESLint configuration
- Use strict TypeScript mode
- Write JSDoc comments
- Run linter: `npm run lint`
- Format code: `npm run format`

## Testing

### Writing Tests

```python
# Python example
def test_signal_parsing():
    parser = OCRParser()
    signal = parser.parse_screenshot('test_image.png')
    assert signal.symbol == 'BTCUSDT'
```

```typescript
// TypeScript example
describe('ExchangeService', () => {
  it('should fetch current price', async () => {
    const price = await exchange.getCurrentPrice('BTCUSDT');
    expect(price).toBeGreaterThan(0);
  });
});
```

### Running Tests

```bash
# OCR Service
cd ocr-service
pytest tests/ -v

# Trading Bot
cd trading-bot
npm test
```

## Pull Request Process

1. Create a feature branch from `develop`
2. Make your changes with clear commit messages
3. Add tests for new functionality
4. Update documentation (README, code comments)
5. Ensure all tests pass
6. Submit PR to `develop` branch

### Commit Message Format

```
type(scope): Brief description

Detailed explanation if needed

- Bullet points for changes
- Reference issues: Fixes #123
```

Types: `feat`, `fix`, `docs`, `style`, `refactor`, `test`, `chore`

## Code Review

All PRs require:
- ✅ Passing CI/CD checks
- ✅ Code review approval
- ✅ Documentation updates
- ✅ Test coverage

## Questions?

Open an issue or discussion on GitHub!
