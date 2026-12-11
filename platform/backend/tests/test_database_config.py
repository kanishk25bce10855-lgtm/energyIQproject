import unittest

from app.db.database import _create_engine


class DatabaseConfigTests(unittest.TestCase):
    def test_postgres_urls_use_psycopg_driver(self):
        for database_url in (
            "postgres://user:pass@db.example.com/energyiq",
            "postgresql://user:pass@db.example.com/energyiq",
            "postgresql+psycopg2://user:pass@db.example.com/energyiq",
        ):
            with self.subTest(database_url=database_url.split("://", 1)[0]):
                engine = _create_engine(database_url)
                self.addCleanup(engine.dispose)
                self.assertEqual(engine.url.drivername, "postgresql+psycopg")

    def test_sqlite_url_keeps_sqlite_driver(self):
        engine = _create_engine("sqlite:///:memory:")
        self.addCleanup(engine.dispose)

        self.assertEqual(engine.url.drivername, "sqlite")
        with engine.connect() as connection:
            self.assertEqual(connection.exec_driver_sql("SELECT 1").scalar_one(), 1)


if __name__ == "__main__":
    unittest.main()
