import ast
import importlib.util
import shutil
from pathlib import Path

import pytest


BACKEND_ROOT = Path(__file__).resolve().parents[1]


@pytest.mark.parametrize(
    ("source_file", "expected_relative_env"),
    [
        (BACKEND_ROOT / "app/models/database.py", Path(".env")),
        (BACKEND_ROOT / "migrations/env.py", Path(".env")),
    ],
)
def test_dotenv_path_resolves_from_backend_file_not_current_directory(
    source_file: Path, expected_relative_env: Path, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    source = ast.parse(source_file.read_text(encoding="utf-8"))
    call = next(
        node
        for node in ast.walk(source)
        if isinstance(node, ast.Call)
        and isinstance(node.func, ast.Name)
        and node.func.id == "load_dotenv"
    )
    fake_file = tmp_path / source_file.relative_to(BACKEND_ROOT)
    expression = ast.Expression(call.args[0])
    resolved_dotenv = eval(
        compile(expression, str(source_file), "eval"),
        {"Path": Path, "__file__": str(fake_file)},
    )

    unrelated_cwd = tmp_path / "somewhere-else"
    unrelated_cwd.mkdir()
    monkeypatch.chdir(unrelated_cwd)
    assert resolved_dotenv == (tmp_path / expected_relative_env).resolve()
    assert resolved_dotenv.is_absolute()


def test_database_module_loads_backend_env_when_started_from_another_directory(
    tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    backend = tmp_path / "backend"
    module_path = backend / "app" / "models" / "database.py"
    module_path.parent.mkdir(parents=True)
    shutil.copyfile(BACKEND_ROOT / "app/models/database.py", module_path)
    (backend / ".env").write_text(
        "DATABASE_URL=sqlite+pysqlite:///isolated-config-test.db\n", encoding="utf-8"
    )
    unrelated_cwd = tmp_path / "outside-backend"
    unrelated_cwd.mkdir()
    monkeypatch.chdir(unrelated_cwd)
    monkeypatch.delenv("DATABASE_URL", raising=False)

    spec = importlib.util.spec_from_file_location("isolated_database_config", module_path)
    assert spec and spec.loader
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)

    assert module.DATABASE_URL == "sqlite+pysqlite:///isolated-config-test.db"
    assert module.engine is not None
    module.engine.dispose()
