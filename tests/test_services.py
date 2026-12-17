import importlib.util
import unittest
from pathlib import Path

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker
from sqlalchemy.pool import StaticPool


ROOT = Path(__file__).resolve().parents[1]


def load_module(name, path):
    spec = importlib.util.spec_from_file_location(name, ROOT / path / "main.py")
    module = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(module)
    return module


class ServiceTests(unittest.TestCase):
    def test_general_api(self):
        api = load_module("general_api", "api-service")
        with TestClient(api.app) as client:
            self.assertEqual(client.get("/api").json()["service"], "General API")
            self.assertEqual(client.get("/api/health").json(), {"status": "UP"})

    def test_employee_crud_and_validation(self):
        service = load_module("employee_api", "employee-service")
        service.engine = create_engine(
            "sqlite://", connect_args={"check_same_thread": False}, poolclass=StaticPool
        )
        service.SessionLocal = sessionmaker(bind=service.engine)
        employee = {"name": "Rahul Sharma", "email": "rahul@example.com", "department": "IT", "salary": 75000}
        with TestClient(service.app) as client:
            self.assertEqual(client.get("/employees/health").status_code, 200)
            response = client.post("/employees", json=employee)
            self.assertEqual(response.status_code, 201)
            employee_id = response.json()["id"]
            self.assertEqual(len(client.get("/employees").json()), 1)
            self.assertEqual(client.get(f"/employees/{employee_id}").json()["name"], employee["name"])
            employee["department"] = "Engineering"
            self.assertEqual(client.put(f"/employees/{employee_id}", json=employee).json()["department"], "Engineering")
            self.assertEqual(client.post("/employees", json={**employee, "email": "invalid"}).status_code, 422)
            self.assertEqual(client.delete(f"/employees/{employee_id}").status_code, 200)
            self.assertEqual(client.get(f"/employees/{employee_id}").status_code, 404)


if __name__ == "__main__":
    unittest.main()