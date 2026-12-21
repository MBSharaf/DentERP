import { useState } from 'react'
import { defaultBranchOf, filterDoctors } from '../intake'
import type { DoctorClinicDto, DoctorSummary } from '../types'

/**
 * Doctor, branch and pickup address move together: picking a doctor picks their default branch
 * and its address; picking a branch fills its address. Until the user chooses, the first doctor is picked.
 */
export function useDoctorSelection(doctors: DoctorSummary[]) {
  const [doctorId, setDoctorId] = useState('')
  const [clinicId, setClinicId] = useState('')
  const [pickupAddress, setPickupAddress] = useState('')
  const [doctorSearch, setDoctorSearch] = useState('')

  const applyDoctor = (doctor: DoctorSummary | undefined, id: string) => {
    const branch = defaultBranchOf(doctor)
    setDoctorId(id)
    setClinicId(branch?.id ?? '')
    setPickupAddress(branch?.address ?? doctor?.defaultClinicAddress ?? '')
  }

  if (!doctorId && doctors.length > 0) applyDoctor(doctors[0], doctors[0].id)

  const selectedDoctor = doctors.find((d) => d.id === doctorId)
  const doctorClinics = selectedDoctor?.clinics ?? []

  const selectDoctor = (id: string) => applyDoctor(doctors.find((d) => d.id === id), id)

  const selectClinic = (id: string) => {
    setClinicId(id)
    const branch = doctorClinics.find((c) => c.id === id)
    if (branch) setPickupAddress(branch.address)
  }

  /** Typing a doctor's exact code picks that doctor straight away. */
  const changeSearch = (value: string) => {
    setDoctorSearch(value)
    const code = value.trim().toLowerCase()
    if (!code) return
    const exact = doctors.find((d) => (d.code ?? '').toLowerCase() === code)
    if (exact) applyDoctor(exact, exact.id)
  }

  const adoptCreatedDoctor = (created: DoctorSummary, address: string) => {
    setDoctorId(created.id)
    setClinicId(created.clinics?.[0]?.id ?? '')
    setPickupAddress(address)
  }

  const adoptCreatedBranch = (branch: DoctorClinicDto) => {
    setClinicId(branch.id)
    setPickupAddress(branch.address)
  }

  return {
    doctorId,
    clinicId,
    pickupAddress,
    setPickupAddress,
    doctorSearch,
    filteredDoctors: filterDoctors(doctors, doctorSearch),
    selectedDoctor,
    doctorClinics,
    selectDoctor,
    selectClinic,
    changeSearch,
    adoptCreatedDoctor,
    adoptCreatedBranch,
  }
}
