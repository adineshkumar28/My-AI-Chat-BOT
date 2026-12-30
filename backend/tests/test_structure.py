"""Phase 1 structural verification tests for Dinesh AI."""

from pathlib import Path
import unittest

ROOT_DIR = Path(__file__).resolve().parents[2]


class TestProjectStructure(unittest.TestCase):
    def test_root_config_files_exist(self) -> None:
        required_files = [
            ".gitignore",
            ".env.example",
            "README.md",
            "PROJECT_STATUS.md",
            "docs/ARCHITECTURE.md",
            "backend/pyproject.toml",
            "backend/requirements.txt",
            "backend/requirements-dev.txt",
            "frontend/.env.example",
        ]
        for rel in required_files:
            with self.subTest(file=rel):
                self.assertTrue((ROOT_DIR / rel).is_file(), f"Missing file: {rel}")

    def test_backend_packages_exist(self) -> None:
        required_dirs = [
            "backend/app",
            "backend/app/core",
            "backend/app/db",
            "backend/app/models",
            "backend/app/schemas",
            "backend/app/api",
            "backend/app/api/routes",
            "backend/app/services",
            "backend/app/prompts",
            "backend/data",
            "backend/uploads",
            "backend/tests",
        ]
        for rel in required_dirs:
            with self.subTest(directory=rel):
                self.assertTrue((ROOT_DIR / rel).is_dir(), f"Missing dir: {rel}")

    def test_frontend_directories_exist(self) -> None:
        required_dirs = [
            "frontend/src/types",
            "frontend/src/config",
            "frontend/src/lib",
            "frontend/src/context",
            "frontend/src/hooks",
            "frontend/src/components",
            "frontend/src/pages",
            "frontend/public",
        ]
        for rel in required_dirs:
            with self.subTest(directory=rel):
                self.assertTrue((ROOT_DIR / rel).is_dir(), f"Missing dir: {rel}")

    def test_env_example_has_no_real_secrets_or_invented_models(self) -> None:
        env_text = (ROOT_DIR / ".env.example").read_text(encoding="utf-8")
        # Ensure ANTHROPIC_API_KEY is empty in example
        self.assertIn("ANTHROPIC_API_KEY=\n", env_text)
        # Ensure model IDs are left empty for explicit configuration
        self.assertIn("ANTHROPIC_HAIKU_MODEL_ID=\n", env_text)
        self.assertIn("ANTHROPIC_SONNET_MODEL_ID=\n", env_text)
        self.assertIn("ANTHROPIC_OPUS_MODEL_ID=\n", env_text)
        # Ensure no sk-ant key leaked
        self.assertNotIn("sk-ant-", env_text)

    def test_frontend_env_example_has_no_secrets(self) -> None:
        env_text = (ROOT_DIR / "frontend" / ".env.example").read_text(encoding="utf-8")
        for line in env_text.splitlines():
            stripped = line.strip()
            if not stripped or stripped.startswith("#"):
                continue
            self.assertTrue(
                stripped.startswith("VITE_"),
                f"Non-VITE env var exposed in frontend/.env.example: {stripped}",
            )
            self.assertNotIn("API_KEY", stripped.upper())


if __name__ == "__main__":
    unittest.main()
