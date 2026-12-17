# Employee Management System

An employee directory with a React frontend, two FastAPI services, and a MySQL database. The application supports creating, viewing, searching, updating, and deleting employee records. Docker packages the services, while Kubernetes runs them behind a single path-based ingress.

> This is a learning project. It has no authentication or authorization, and the included database credentials are examples. Do not expose it to untrusted users or use the sample secrets in production.

## Contents

- [Architecture](#architecture)
- [Technology Stack](#technology-stack)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Configuration](#configuration)
- [Local Development](#local-development)
- [Build and Publish](#build-and-publish)
- [Minikube Deployment](#minikube-deployment)
- [Verify](#verify)
- [Troubleshooting and Cleanup](#troubleshooting-and-cleanup)

## Architecture

```mermaid
flowchart LR
    Browser[Browser] --> Ingress[Ingress controller :80]
    Ingress -->|/| Frontend[React / Nginx :3000]
    Ingress -->|/api| API[General FastAPI :8000]
    Ingress -->|/employees| Employee[Employee FastAPI :8080]
    Employee --> MySQL[(MySQL :3306)]
    MySQL --> PVC[Persistent volume claim]
```

The ingress routes requests by path without rewriting URLs. The frontend calls `/employees` on the same origin; the employee service reads and writes MySQL. The general API provides application information and health status. In Kubernetes, ConfigMap and Secret values are injected as environment variables, and a PersistentVolumeClaim retains MySQL data across pod restarts.

The employee service initializes its table on startup, retries database connections, and coordinates schema creation between replicas. Its health endpoint reports that the process is running; it does not continuously check database connectivity.

## Technology Stack

| Component | Technology | Port |
| --- | --- | --- |
| Frontend | React, Vite, Nginx | 3000 |
| General API | Python, FastAPI, Uvicorn | 8000 |
| Employee service | Python, FastAPI, SQLAlchemy, PyMySQL | 8080 |
| Database | MySQL 8.4 | 3306 |
| Routing | Kubernetes Ingress | 80 |
| Containers and orchestration | Docker, Kubernetes, Minikube | - |
| Optional host | AWS EC2, Ubuntu 24.04 | - |

## Project Structure

```text
employee-k8s-project/
├── api-service/
│   ├── main.py                 # General API and health endpoints
│   ├── requirements.txt        # Python dependencies
│   └── Dockerfile              # General API image
├── employee-service/
│   ├── main.py                 # Employee API, schemas, and database model
│   ├── requirements.txt        # Python and MySQL dependencies
│   └── Dockerfile              # Employee service image
├── frontend/
│   ├── src/
│   │   ├── App.jsx             # Directory, search, and CRUD interface
│   │   ├── App.css             # Application styles
│   │   ├── index.css           # Global styles
│   │   ├── main.jsx            # React entry point
│   │   └── assets/             # Frontend assets
│   ├── public/                 # Static public assets
│   ├── index.html              # HTML entry point
│   ├── package.json            # Dependencies and scripts
│   ├── package-lock.json       # Locked dependency versions
│   ├── vite.config.js          # Vite server and development proxy
│   ├── nginx.conf              # Production static-file server
│   ├── Dockerfile              # Multi-stage frontend image
│   ├── .dockerignore           # Files excluded from the build context
│   └── .oxlintrc.json          # Frontend lint configuration
├── k8s/
│   ├── namespace.yaml          # employee-system namespace
│   ├── configmap.yaml          # Database connection settings
│   ├── secret.yaml             # Example database credentials
│   ├── mysql.yaml              # MySQL StatefulSet, Service, and PVC template
│   ├── api.yaml                # General API Deployment and Service
│   ├── employee.yaml           # Employee Deployment and Service
│   ├── frontend.yaml           # Frontend Deployment and Service
│   └── ingress.yaml            # Path-based routing
├── tests/
│   └── test_services.py        # API and CRUD tests using SQLite
├── .gitignore                  # Local and generated files excluded from Git
└── README.md
```

Generated directories such as `.venv/`, `node_modules/`, `dist/`, and `__pycache__/` are not needed in version control. The frontend also contains Vite's starter README and its own `.gitignore`.

## API Reference

| Method | Path | Description |
| --- | --- | --- |
| GET | `/` | React frontend |
| GET | `/api` | General application information |
| GET | `/api/health` | General API health |
| GET | `/employees/health` | Employee service health |
| POST | `/employees` | Create an employee; returns `201` |
| GET | `/employees` | List employees |
| GET | `/employees/{id}` | Get an employee |
| PUT | `/employees/{id}` | Replace an employee's details |
| DELETE | `/employees/{id}` | Delete an employee |
| GET | `/employees/docs` | Employee service Swagger UI |
| GET | `/employees/openapi.json` | Employee service OpenAPI schema |

Create and update requests accept JSON with `name` (1-100 characters), `email` (a valid address, up to 150 characters), `department` (1-100 characters), and `salary` (a non-negative number). Responses include the generated integer `id`. Missing IDs return `404`; invalid input returns `422`.

```json
{
  "name": "Rahul Sharma",
  "email": "rahul@example.com",
  "department": "Engineering",
  "salary": 75000
}
```

## Configuration

| Variable | Local default | Kubernetes source | Purpose |
| --- | --- | --- | --- |
| `DB_HOST` | `localhost` | ConfigMap | MySQL hostname |
| `DB_PORT` | `3306` | ConfigMap | MySQL port |
| `DB_NAME` | `employee_db` | ConfigMap | Database name |
| `DB_USERNAME` | `employee` | Secret | Application database user |
| `DB_PASSWORD` | empty | Secret | Application database password |
| `MYSQL_ROOT_PASSWORD` | Set when starting MySQL | Secret | MySQL administrator password; not passed to the employee service |
| `APP_ENV` | Not used by application code | ConfigMap | Reserved environment label |

The MySQL image uses `MYSQL_DATABASE`, `MYSQL_USER`, `MYSQL_PASSWORD`, and `MYSQL_ROOT_PASSWORD` for first-time initialization. The StatefulSet maps these from the ConfigMap and Secret. The employee service receives only its own database credentials, not the root password.

## Local Development

Requires Node.js 22.12 or newer, Python 3.12+, and MySQL 8.4. Once the files have been pushed to GitHub, clone the project and enter its directory:

```sh
git clone https://github.com/shrimish35/employee-k8s-project.git
cd employee-k8s-project
```

Start MySQL with Docker, or use an existing MySQL instance configured with the same database and user:

```sh
docker run --name employee-mysql -d -p 3306:3306 \
  -e MYSQL_DATABASE=employee_db -e MYSQL_USER=employee \
  -e MYSQL_PASSWORD='Employee@123' -e MYSQL_ROOT_PASSWORD='Root@123' \
  -v employee-mysql-data:/var/lib/mysql mysql:8.4
```

From the project root, install Python dependencies and start the APIs in separate terminals:

```sh
python3 -m venv .venv
.venv/bin/pip install -r api-service/requirements.txt -r employee-service/requirements.txt
.venv/bin/uvicorn main:app --app-dir api-service --port 8000
```

```sh
export DB_HOST=localhost DB_PORT=3306 DB_NAME=employee_db DB_USERNAME=employee DB_PASSWORD='Employee@123'
.venv/bin/uvicorn main:app --app-dir employee-service --port 8080
```

In another terminal, run the frontend. Vite proxies `/api` and `/employees` to the local APIs.

```sh
cd frontend
npm ci
npm run dev
```

Open http://localhost:3000. MySQL creates the configured user and database only when its data directory is first initialized. Changing credentials later requires updating MySQL itself as well as the application configuration.

## Build and Publish

To build the images locally from the project root:

```sh
docker build -t general-api:1.0 ./api-service
docker build -t employee-service:1.0 ./employee-service
docker build -t employee-frontend:1.0 ./frontend
docker images
```

To publish, Docker and an authenticated Docker Hub account are required. Create public repositories or configure Kubernetes image pull credentials. Use your own Docker Hub username, not the example account.

```sh
export DOCKER_USER=your-docker-username
docker login -u "$DOCKER_USER"
docker buildx build --platform linux/amd64,linux/arm64 -t "$DOCKER_USER/general-api:1.0" --push ./api-service
docker buildx build --platform linux/amd64,linux/arm64 -t "$DOCKER_USER/employee-service:1.0" --push ./employee-service
docker buildx build --platform linux/amd64,linux/arm64 -t "$DOCKER_USER/employee-frontend:1.0" --push ./frontend
docker buildx imagetools inspect "$DOCKER_USER/general-api:1.0"
docker buildx imagetools inspect "$DOCKER_USER/employee-service:1.0"
docker buildx imagetools inspect "$DOCKER_USER/employee-frontend:1.0"
```

Enter a Docker Hub access token directly at the password prompt. Multi-platform builds require a buildx builder that supports both architectures.

## Minikube Deployment

The manifests are a training setup. Replace `YOUR_DOCKER_USER` in the three deployment manifests with your own registry namespace before applying them. The credentials in `k8s/secret.yaml` are public examples, not secure secrets. For real deployments, create the Secret outside source control, enable encryption at rest and least-privilege access, use TLS and authentication, and use a maintained ingress or Gateway API controller. Kubernetes Secrets are not encrypted merely by using `stringData`.

```sh
minikube start --driver=docker --cpus=2 --memory=5120
minikube addons enable ingress
kubectl rollout status deployment/ingress-nginx-controller -n ingress-nginx --timeout=300s
kubectl get storageclass
kubectl apply -f k8s/namespace.yaml
kubectl apply -f k8s/configmap.yaml -f k8s/secret.yaml
kubectl apply -f k8s/mysql.yaml
kubectl rollout status statefulset/mysql -n employee-system --timeout=300s
kubectl apply -f k8s/api.yaml -f k8s/employee.yaml -f k8s/frontend.yaml -f k8s/ingress.yaml
kubectl rollout status deployment/api-deployment -n employee-system
kubectl rollout status deployment/employee-deployment -n employee-system --timeout=300s
kubectl rollout status deployment/frontend-deployment -n employee-system
kubectl get pods,svc,pvc,ingress -n employee-system
```

Minikube must have a default StorageClass. The MySQL StatefulSet requests a 2 GiB persistent volume; it persists independently of the pod. Minikube's NGINX ingress addon is intended here only for the lab: the community ingress-nginx project is retired. On a local machine, forward ingress to localhost:

```sh
kubectl port-forward -n ingress-nginx service/ingress-nginx-controller 8080:80
```

Open http://localhost:8080. For a temporary AWS EC2 lab, use Ubuntu 24.04, a suitable instance (for example t3.large, 30 GiB storage), Docker, kubectl and Minikube. Restrict SSH port 22 and TCP port 8080 in the security group to your IP. Run the deployment commands on EC2 and, only for this temporary lab, use `kubectl port-forward --address=0.0.0.0 -n ingress-nginx service/ingress-nginx-controller 8080:80`; visit `http://EC2_PUBLIC_IP:8080`. This is unencrypted and unauthenticated, not a production exposure method. AWS resources incur charges. Do not expose MySQL publicly.

### Ubuntu 24.04 EC2 prerequisites

Launch an instance with a public IPv4 address and an SSH key pair. From your machine, connect with `ssh -i employee-key.pem ubuntu@EC2_PUBLIC_IP` after restricting the key file with `chmod 400 employee-key.pem`. Alternatively, use an appropriately configured AWS Session Manager connection. On the EC2 instance:

```sh
sudo apt update
sudo apt install -y curl git ca-certificates docker.io
sudo systemctl enable --now docker
sudo usermod -aG docker "$USER"
newgrp docker
docker run --rm hello-world

ARCH=$(dpkg --print-architecture)
K8S_VERSION=$(curl -fsSL https://dl.k8s.io/release/stable.txt)
curl -LO "https://dl.k8s.io/release/${K8S_VERSION}/bin/linux/${ARCH}/kubectl"
sudo install -o root -g root -m 0755 kubectl /usr/local/bin/kubectl
curl -LO "https://storage.googleapis.com/minikube/releases/latest/minikube-linux-${ARCH}"
sudo install -o root -g root -m 0755 "minikube-linux-${ARCH}" /usr/local/bin/minikube
kubectl version --client
minikube version
```

Docker group membership grants powerful host access; add only trusted users. Transfer the prepared manifests to EC2 using `scp -i employee-key.pem -r k8s ubuntu@EC2_PUBLIC_IP:~/` or an authorized repository, then run the Minikube deployment commands above from the directory containing `k8s/`. Ensure the images have been published and the registry placeholders replaced first. The port-forward must remain running for the duration of the demonstration.

## Verify

```sh
export BASE_URL=http://localhost:8080
curl "$BASE_URL/api"
curl "$BASE_URL/api/health"
curl -X POST "$BASE_URL/employees" -H 'Content-Type: application/json' \
  -d '{"name":"Rahul Sharma","email":"rahul@example.com","department":"IT","salary":75000}'
curl "$BASE_URL/employees"
curl "$BASE_URL/employees/1"
curl -X PUT "$BASE_URL/employees/1" -H 'Content-Type: application/json' \
  -d '{"name":"Rahul Sharma","email":"rahul@example.com","department":"Engineering","salary":95000}'
curl -X DELETE "$BASE_URL/employees/1"
```

Use the ID returned by the POST if it is not `1`. Inspect the database with `kubectl exec -it -n employee-system mysql-0 -- mysql -u employee -p employee_db` and enter the configured password at the prompt.

Run the API tests locally with `.venv/bin/pip install httpx` followed by `.venv/bin/python -m unittest discover -s tests -v`. The tests use an in-memory SQLite database and do not replace integration testing against MySQL.

Build and lint the frontend with:

```sh
cd frontend
npm run build
npm run lint
```

## Troubleshooting and Cleanup

- **Frontend reports a 502:** Start the employee service on port 8080 and confirm its database connection. Locally, Vite forwards `/employees` to that service; in Kubernetes, check ingress and service endpoints.
- **Employee pods restart or cannot connect:** Check `kubectl logs -n employee-system deployment/employee-deployment`, the MySQL pod logs, the ConfigMap, and the Secret. MySQL must finish initializing before the service starts.
- **MySQL pod is pending:** Check `kubectl get pvc -n employee-system` and `kubectl describe pvc -n employee-system`; Minikube needs a working default StorageClass and available disk space.
- **Image pull fails:** Replace `YOUR_DOCKER_USER` in all three deployment manifests, publish the matching image tags, and configure `imagePullSecrets` for private images.
- **Changed credentials do not work:** The MySQL image only applies its initialization variables to an empty data directory. Update the MySQL user/password in the existing database and synchronize the Kubernetes Secret or local environment.
- **Ingress is unreachable:** Confirm the ingress controller is ready, the `nginx` IngressClass exists, and the port-forward is still running. On EC2, also check the security group and your source IP.

To stop the local MySQL container without deleting its data, run `docker stop employee-mysql`; restart it with `docker start employee-mysql`. Remove Kubernetes application resources with `kubectl delete namespace employee-system` after saving any data you need. StatefulSet PVCs and persistent volumes can outlive workloads; inspect their reclaim policy and delete them separately only when you intend to permanently remove the database. Similarly, deleting the Docker volume `employee-mysql-data` permanently removes the local database.