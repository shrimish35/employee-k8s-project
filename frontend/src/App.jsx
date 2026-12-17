import { useEffect, useState } from 'react'
import { BriefcaseBusiness, Check, CircleAlert, ClipboardList, Pencil, Plus, Search, Trash2, Users, X } from 'lucide-react'
import './App.css'

const emptyForm = { name: '', email: '', department: '', salary: '' }
const API_URL = '/employees'

async function request(url, options) {
  const response = await fetch(url, options)
  if (!response.ok) {
    let message = `Request failed (${response.status})`
    try {
      const body = await response.json()
      if (typeof body.detail === 'string') message = body.detail
      else if (Array.isArray(body.detail)) message = body.detail.map(item => item.msg).join(', ')
    } catch { message = `Request failed (${response.status})` }
    throw new Error(message)
  }
  return response.json()
}

function App() {
  const [employees, setEmployees] = useState([])
  const [form, setForm] = useState(emptyForm)
  const [editId, setEditId] = useState(null)
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')

  async function loadEmployees() {
    try {
      setEmployees(await request(API_URL))
      setError('')
    } catch (err) {
      setError(err.message)
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => { loadEmployees() }, [])

  function resetForm() {
    setForm(emptyForm)
    setEditId(null)
  }

  async function saveEmployee(event) {
    event.preventDefault()
    setSaving(true)
    setError('')
    try {
      await request(editId !== null ? `${API_URL}/${editId}` : API_URL, {
        method: editId !== null ? 'PUT' : 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ ...form, salary: Number(form.salary) }),
      })
      resetForm()
      await loadEmployees()
    } catch (err) {
      setError(err.message)
    } finally {
      setSaving(false)
    }
  }

  function editEmployee(employee) {
    setForm({ name: employee.name, email: employee.email, department: employee.department, salary: employee.salary })
    setEditId(employee.id)
    document.getElementById('employee-form')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
  }

  async function deleteEmployee(id) {
    if (!window.confirm('Delete this employee?')) return
    try {
      await request(`${API_URL}/${id}`, { method: 'DELETE' })
      if (editId === id) resetForm()
      await loadEmployees()
    } catch (err) {
      setError(err.message)
    }
  }

  const filtered = employees.filter(employee =>
    [employee.name, employee.email, employee.department].some(value => value.toLowerCase().includes(query.toLowerCase().trim())),
  )
  const departments = new Set(employees.map(employee => employee.department.trim().toLowerCase())).size

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="brand"><span className="brand-mark"><Users size={19} /></span><span>people<span className="brand-dot">.</span>directory</span></div>
        <div className="topbar-right"><span className="workspace-label">WORKSPACE</span><span className="workspace-name">Employee management</span><span className="profile">EM</span></div>
      </header>
      <main className="main-content">
        <div className="breadcrumb">WORKSPACE <span>/</span> PEOPLE</div>
        <div className="page-heading"><div><div className="eyebrow"><span /> PEOPLE OPERATIONS</div><h1>Employee directory</h1><p>A clear view of the people behind your organization.</p></div><a className="primary-button heading-button" href="#employee-form"><Plus size={17} /> Add employee</a></div>
        <div className="summary-strip">
          <div className="summary-item"><span className="summary-icon green"><Users size={18} /></span><div><span className="summary-label">TOTAL EMPLOYEES</span><strong>{loading ? '--' : employees.length}</strong></div></div>
          <div className="summary-item"><span className="summary-icon yellow"><BriefcaseBusiness size={18} /></span><div><span className="summary-label">DEPARTMENTS</span><strong>{loading ? '--' : departments}</strong></div></div>
          <div className="summary-note"><span className="status-dot" /> Employee records</div>
        </div>
        {error && <div className="error-message" role="alert"><CircleAlert size={18} /><span>{error}</span><button type="button" onClick={() => setError('')} aria-label="Dismiss error"><X size={16} /></button></div>}
        <section className="directory-section" aria-labelledby="directory-title">
          <div className="section-heading"><div><div className="section-kicker">YOUR PEOPLE</div><h2 id="directory-title">All employees <span className="count">{employees.length}</span></h2></div><label className="search-box"><Search size={17} /><span className="sr-only">Search employees</span><input value={query} onChange={event => setQuery(event.target.value)} placeholder="Search employees..." /></label></div>
          <div className="table-wrap"><table><thead><tr><th>EMPLOYEE</th><th>DEPARTMENT</th><th>SALARY</th><th>EMPLOYEE ID</th><th className="actions-heading">ACTIONS</th></tr></thead><tbody>
            {filtered.map(employee => <tr key={employee.id}><td><div className="person"><span className="avatar">{employee.name.trim().split(/\s+/).slice(0, 2).map(part => part[0]).join('').toUpperCase()}</span><div><strong>{employee.name}</strong><span>{employee.email}</span></div></div></td><td><span className="department">{employee.department}</span></td><td className="salary">{new Intl.NumberFormat('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 }).format(employee.salary)}</td><td className="employee-id">#{String(employee.id).padStart(4, '0')}</td><td><div className="row-actions"><button title="Edit employee" aria-label={`Edit ${employee.name}`} onClick={() => editEmployee(employee)}><Pencil size={16} /></button><button title="Delete employee" aria-label={`Delete ${employee.name}`} onClick={() => deleteEmployee(employee.id)}><Trash2 size={16} /></button></div></td></tr>)}
          </tbody></table>{!filtered.length && <div className="empty-state"><ClipboardList size={23} /><strong>{loading ? 'Loading employees...' : query ? 'No matching employees' : 'No employees yet'}</strong><span>{!loading && (query ? 'Try a different search.' : 'Add your first employee below.')}</span></div>}</div>
          <div className="table-footer">Showing {filtered.length} of {employees.length} employees</div>
        </section>
        <section className="form-section" id="employee-form" aria-labelledby="form-title"><div className="form-intro"><div className="section-kicker">EMPLOYEE DETAILS</div><h2 id="form-title">{editId !== null ? 'Edit employee' : 'Add an employee'}</h2><p>{editId !== null ? `Updating employee #${String(editId).padStart(4, '0')}` : 'Keep your directory up to date.'}</p></div><form onSubmit={saveEmployee}><div className="form-grid"><label>Full name<input name="name" placeholder="e.g. Rahul Sharma" value={form.name} maxLength={100} onChange={event => setForm({ ...form, name: event.target.value })} required /></label><label>Email address<input name="email" type="email" placeholder="e.g. rahul@example.com" value={form.email} maxLength={150} onChange={event => setForm({ ...form, email: event.target.value })} required /></label><label>Department<input name="department" placeholder="e.g. Engineering" value={form.department} maxLength={100} onChange={event => setForm({ ...form, department: event.target.value })} required /></label><label>Salary<input name="salary" type="number" min="0" step="0.01" placeholder="e.g. 75000" value={form.salary} onChange={event => setForm({ ...form, salary: event.target.value })} required /></label></div><div className="form-actions">{editId !== null && <button className="secondary-button" type="button" onClick={resetForm}>Cancel</button>}<button className="primary-button" disabled={saving} type="submit">{editId !== null ? <Check size={16} /> : <Plus size={16} />}{saving ? 'Saving...' : editId !== null ? 'Save changes' : 'Add employee'}</button></div></form></section>
        <footer><span>PEOPLE DIRECTORY</span><span>Employee management, made simple.</span></footer>
      </main>
    </div>
  )
}

export default App