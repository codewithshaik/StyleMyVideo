import importlib.util
import json
import tempfile
import unittest
from pathlib import Path
from zipfile import ZipFile

SPEC = importlib.util.spec_from_file_location(
    "skills_library", Path(__file__).resolve().parents[1] / "scripts/skills-library.py")
library = importlib.util.module_from_spec(SPEC)
SPEC.loader.exec_module(library)


class SkillLibraryTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.root = Path(self.temp.name)
        self.addCleanup(self.temp.cleanup)
        self.store = self.root / "library"
        self.archive = self.root / "source.zip"

    def make_archive(self, revision="a" * 40, extras=None):
        files = {
            "INDEX.md": "# Index",
            "motion/SKILL.md": "---\nname: motion\ndescription: >\n  Motion and sound\n  for video.\nlicense: MIT\n---\n# Skill",
            "motion/references/audio.md": "# Audio",
            "_licenses/MIT.txt": "notice",
        }
        files.update(extras or {})
        with ZipFile(self.archive, "w") as archive:
            archive.comment = revision.encode()
            for name, content in files.items():
                archive.writestr("claude-skills-library-main/" + name, content)

    def test_sync_search_and_immutable_repeat(self):
        self.make_archive()
        index = library.import_archive(self.archive, self.store)
        self.assertEqual(index["skillCount"], 1)
        self.assertEqual(index["fileCount"], 4)
        self.assertEqual(library.find_skills(index, "motion sound")[0]["id"], "motion")
        self.assertEqual(index["skills"][0]["references"], ["motion/references/audio.md"])
        self.assertEqual(index, library.import_archive(self.archive, self.store))
        self.assertEqual(json.loads((self.store / "index.json").read_text()), index)
        self.make_archive("b" * 40)
        library.import_archive(self.archive, self.store)
        self.assertTrue((self.store / "snapshots" / ("a" * 40)).exists())

    def test_reject_traversal_and_executable_without_replacing_index(self):
        self.make_archive()
        index = library.import_archive(self.archive, self.store)
        for filename in ("../escape.md", "motion/run.sh"):
            self.make_archive("b" * 40, {filename: "bad"})
            with self.assertRaises(ValueError):
                library.import_archive(self.archive, self.store)
            self.assertEqual(json.loads((self.store / "index.json").read_text()), index)

    def test_refuse_changed_snapshot(self):
        self.make_archive()
        library.import_archive(self.archive, self.store)
        target = self.store / "snapshots" / ("a" * 40) / "motion/SKILL.md"
        target.write_text("local change")
        with self.assertRaises(ValueError):
            library.import_archive(self.archive, self.store)
        self.assertEqual(target.read_text(), "local change")


if __name__ == "__main__":
    unittest.main()
