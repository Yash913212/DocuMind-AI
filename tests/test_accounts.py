import tempfile
import unittest

from fastapi import FastAPI, Request
from fastapi.testclient import TestClient

from backend.accounts import AccountSite, account_path, provision, settings


class AccountIsolation(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.root = temp.name
        self.origin = "http://127.0.0.1:3211"
        self.keys = {user: provision(self.root, user) for user in ("reader", "owner")}
        self.clients = {}
        self.data = {}
        for name in self.keys:
            digest, env = settings(self.root, name, self.origin)
            self.data[name] = env["DATA_DIR"]
            self.assertEqual(env["VECTOR_STORE_BACKEND"], "chroma")
            api = FastAPI()

            @api.get("/documents")
            def check(request: Request):
                return {"forwarded": "authorization" in request.headers}

            self.clients[name] = TestClient(AccountSite(api, name, digest, self.origin,
                                                       "http://127.0.0.1:3210"), base_url=self.origin)

    def test_no_shared_storage_or_credential(self):
        self.assertNotEqual(self.data["reader"], self.data["owner"])
        for who, client in self.clients.items():
            self.assertEqual(client.get("/").status_code, 401)
            self.assertEqual(client.get("/service/documents").status_code, 401)
            for user, key in self.keys.items():
                result = client.get("/service/documents", auth=(user, key))
                self.assertEqual(result.status_code, 200 if user == who else 401)
                if result.is_success:
                    self.assertFalse(result.json()["forwarded"])

    def test_wrong_origin_and_host_and_no_overwrite(self):
        for header in [{"origin": "https://other.invalid"}, {"host": "other.invalid"}]:
            self.assertEqual(self.clients["owner"].get("/service/documents", headers=header).status_code, 403)
        with self.assertRaises(ValueError):
            account_path(self.root, "../reader")
        with self.assertRaises(FileExistsError):
            provision(self.root, "owner")
        with self.assertRaises(ValueError):
            settings(self.root, "owner", "http://public.example")
