import asyncio
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, HTTPException
from pydantic import BaseModel, ConfigDict, EmailStr, Field
from sqlalchemy import Column, Float, Integer, String, create_engine, text
from sqlalchemy.engine import URL
from sqlalchemy.exc import OperationalError
from sqlalchemy.orm import Session, declarative_base, sessionmaker

database_url = URL.create(
    drivername="mysql+pymysql",
    username=os.getenv("DB_USERNAME", "employee"),
    password=os.getenv("DB_PASSWORD", ""),
    host=os.getenv("DB_HOST", "localhost"),
    port=int(os.getenv("DB_PORT", "3306")),
    database=os.getenv("DB_NAME", "employee_db"),
)
engine = create_engine(database_url, pool_pre_ping=True)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


class Employee(Base):
    __tablename__ = "employees"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String(100), nullable=False)
    email = Column(String(150), nullable=False)
    department = Column(String(100), nullable=False)
    salary = Column(Float, nullable=False)


class EmployeeRequest(BaseModel):
    name: str = Field(min_length=1, max_length=100)
    email: EmailStr = Field(max_length=150)
    department: str = Field(min_length=1, max_length=100)
    salary: float = Field(ge=0, allow_inf_nan=False)


class EmployeeResponse(EmployeeRequest):
    id: int
    model_config = ConfigDict(from_attributes=True)


@asynccontextmanager
async def lifespan(app: FastAPI):
    for attempt in range(30):
        try:
            with engine.connect() as connection:
                if connection.dialect.name == "mysql":
                    locked = connection.execute(text("SELECT GET_LOCK('employee_schema_init', 30)")).scalar()
                    if locked != 1:
                        raise RuntimeError("Could not acquire schema initialization lock")
                    try:
                        Base.metadata.create_all(bind=connection)
                    finally:
                        connection.execute(text("SELECT RELEASE_LOCK('employee_schema_init')"))
                else:
                    Base.metadata.create_all(bind=connection)
            break
        except OperationalError:
            if attempt == 29:
                raise
            await asyncio.sleep(2)
    yield


app = FastAPI(
    title="Employee CRUD Service",
    lifespan=lifespan,
    docs_url="/employees/docs",
    openapi_url="/employees/openapi.json",
)


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


@app.get("/employees/health")
def health():
    return {"status": "UP"}


@app.post("/employees", response_model=EmployeeResponse, status_code=201)
def create_employee(employee: EmployeeRequest, db: Session = Depends(get_db)):
    record = Employee(**employee.model_dump())
    db.add(record)
    db.commit()
    db.refresh(record)
    return record


@app.get("/employees", response_model=list[EmployeeResponse])
def get_employees(db: Session = Depends(get_db)):
    return db.query(Employee).order_by(Employee.id).all()


def find_employee(db: Session, employee_id: int):
    employee = db.get(Employee, employee_id)
    if employee is None:
        raise HTTPException(status_code=404, detail="Employee not found")
    return employee


@app.get("/employees/{employee_id}", response_model=EmployeeResponse)
def get_employee(employee_id: int, db: Session = Depends(get_db)):
    return find_employee(db, employee_id)


@app.put("/employees/{employee_id}", response_model=EmployeeResponse)
def update_employee(employee_id: int, request: EmployeeRequest, db: Session = Depends(get_db)):
    employee = find_employee(db, employee_id)
    for key, value in request.model_dump().items():
        setattr(employee, key, value)
    db.commit()
    db.refresh(employee)
    return employee


@app.delete("/employees/{employee_id}")
def delete_employee(employee_id: int, db: Session = Depends(get_db)):
    employee = find_employee(db, employee_id)
    db.delete(employee)
    db.commit()
    return {"message": "Employee deleted successfully"}