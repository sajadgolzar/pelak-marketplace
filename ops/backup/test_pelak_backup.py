import importlib.util
import json
from pathlib import Path
import tempfile
import tarfile
import unittest

spec=importlib.util.spec_from_file_location("backup",Path(__file__).with_name("pelak_backup.py"))
b=importlib.util.module_from_spec(spec)
spec.loader.exec_module(b)

class BackupTests(unittest.TestCase):
    def make_archive(self, base, corrupt=False, missing_bucket=False, missing_dump=False):
        root=base/"root"
        (root/"database").mkdir(parents=True)
        for name in ("roles.sql","schema.sql","data.sql","migration_schema.sql","migration_data.sql","managed_schema_reference.sql"):
            if not (missing_dump and name=="data.sql"):
                (root/"database"/name).write_text("-- synthetic test only")
        (root/"storage").mkdir()
        (root/"storage"/"fake.jpg").write_bytes(b"synthetic")
        files=b.inventory(root)
        (root/"manifest.json").write_text(json.dumps({"format":1,"buckets":sorted(b.REQUIRED_BUCKETS-({"car-images"} if missing_bucket else set())),"files":files}))
        if corrupt:
            (root/"storage"/"fake.jpg").write_bytes(b"modified")
        archive=base/"sample.tar.gz"
        with tarfile.open(archive,"w:gz") as tar:
            for p in root.iterdir():
                tar.add(p,arcname=p.name)
        return archive

    def test_valid(self):
        with tempfile.TemporaryDirectory() as d:
            self.assertEqual(len(b.verify_archive(self.make_archive(Path(d)))["files"]),7)

    def test_corruption(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(RuntimeError):
                b.verify_archive(self.make_archive(Path(d),corrupt=True))

    def test_missing_bucket(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(RuntimeError):
                b.verify_archive(self.make_archive(Path(d),missing_bucket=True))

    def test_missing_dump(self):
        with tempfile.TemporaryDirectory() as d:
            with self.assertRaises(RuntimeError):
                b.verify_archive(self.make_archive(Path(d),missing_dump=True))

    def test_unsafe_path(self):
        with tempfile.TemporaryDirectory() as d:
            path=Path(d)/"bad.tar.gz"
            with tarfile.open(path,"w:gz") as tar:
                tar.addfile(tarfile.TarInfo("../outside"))
            with self.assertRaises(RuntimeError):
                b.verify_archive(path)

    def test_refuse_git_directory(self):
        with tempfile.TemporaryDirectory() as d:
            p=Path(d); (p/".git").mkdir()
            with self.assertRaises(RuntimeError):
                b.private_dir(p)

if __name__=="__main__":
    unittest.main()
