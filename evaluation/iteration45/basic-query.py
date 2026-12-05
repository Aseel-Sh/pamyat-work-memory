"""Execute pinned Basic Memory pure query compiler functions only. No application import/install."""
import ast
import hashlib
import json
from pathlib import Path
import re
import subprocess

root = Path(__file__).resolve().parents[2]
source = subprocess.check_output(["git", "-C", str(root / ".benchmark-cache/basic-full"), "show", "3a7b15366e66a7ded73f0705b28b17293a3ae65a:src/basic_memory/repository/sqlite_search_query.py"], text=True, encoding="utf-8")
tree = ast.parse(source)
functions = {"needs_quoting", "_is_caller_quoted", "_prepare_query_word", "prepare_single_term", "prepare_parenthetical_term", "prepare_boolean_query", "prepare_search_term"}
constants = {"_NEEDS_QUOTING_CHARS", "_PROBLEMATIC_CHARS", "_SPACE_OR_SPECIAL_CHARS", "_WORD_QUOTING_CHARS", "_BOOLEAN_OPERATOR_PATTERN"}
nodes = [n for n in tree.body if isinstance(n, ast.FunctionDef) and n.name in functions or isinstance(n, ast.Assign) and any(isinstance(t, ast.Name) and t.id in constants for t in n.targets)]
namespace = {"re": re}
exec(compile(ast.Module(body=nodes, type_ignores=[]), "pinned-basic-query-compiler", "exec"), namespace)
cases = ["When did Mira implement isolated validation tests?", "SIG409 cache", "config.json", '"durable disk queue"']
results = [{"query": q, "prepared": namespace["prepare_search_term"](q)} for q in cases]
assert "AND" in results[0]["prepared"]
assert results[2]["prepared"] == '"config.json"*'
(Path(__file__).parent / "results-basic-component.json").write_text(json.dumps({"scope": "Pure query compiler executed from pinned source via AST; no Basic Memory package import, database, ingestion, relaxed retry, telemetry or full retrieval test. This is not a Basic Memory benchmark score.", "sourceSHA256": hashlib.sha256(source.encode()).hexdigest(), "cases": results}, indent=2) + "\n", encoding="utf-8")
print("Basic Memory pure query compiler: four cases executed; full application remains untested.")
