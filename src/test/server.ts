import { setupServer } from "msw/node";
import {
  getAllergyTypesMock,
  getAppointmentsMock,
  getClinicsMock,
  getMeMock,
  getPatientsMock,
  getProvidersMock,
  getReferenceDataMock,
  getSearchMock,
  getStatusMock,
  getUserRolesMock,
} from "@/lib/api/gen/index.msw";

export const server = setupServer(
  ...getAllergyTypesMock(),
  ...getAppointmentsMock(),
  ...getClinicsMock(),
  ...getMeMock(),
  ...getPatientsMock(),
  ...getProvidersMock(),
  ...getReferenceDataMock(),
  ...getSearchMock(),
  ...getStatusMock(),
  ...getUserRolesMock(),
);
