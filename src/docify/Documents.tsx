import { Document, Page, StyleSheet, Text, View } from "@react-pdf/renderer";
import { PECHeader } from "./PECHeader";
import type {
  AuditoriumPermissionPdfData,
  LetterPdfData,
  RoomPermissionPdfData,
} from "./types";

const tableStyles = StyleSheet.create({
  page: {
    padding: 30,
    fontSize: 13,
    flexDirection: "column",
  },
  titleText: {
    fontSize: 12,
    fontFamily: "Times-Bold",
    textDecoration: "underline",
    lineHeight: 1.45,
  },
  section: {
    margin: 10,
    padding: 10,
    flexGrow: 1,
  },
  table: {
    width: "auto",
    borderStyle: "solid",
    borderWidth: 1,
    borderColor: "#000",
  },
  tableRow: {
    flexDirection: "row",
  },
  tableCol: {
    width: "50%",
    borderRightWidth: 1,
    borderBottomWidth: 1,
    borderColor: "#000",
    padding: 6,
  },
  tableCellMain: {
    fontSize: 12,
    fontFamily: "Times-Bold",
  },
  tableCell: {
    fontSize: 12,
    fontFamily: "Times-Roman",
  },
  lastCol: {
    borderRightWidth: 0,
  },
  lastRow: {
    borderBottomWidth: 0,
  },
  note: {
    marginTop: 18,
    fontSize: 10,
  },
  signatureContainer: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 46,
  },
  signature: {
    fontFamily: "Times-Bold",
    fontSize: 12,
  },
});

export function RoomPermissionDocument({
  formData,
}: {
  formData: RoomPermissionPdfData;
}) {
  const rows = [
    { label: "Name of Club/Society", value: formData.society },
    { label: "Event Name", value: formData.eventName },
    { label: "Brief Event Description", value: formData.eventDescription },
    { label: "Date", value: formData.date },
    { label: "Time", value: formData.time },
    { label: "Room Number", value: formData.roomNumber },
    { label: "Department", value: formData.department },
    { label: "Expected participation & Audience", value: formData.audience },
  ];

  return (
    <Document>
      <Page size="A4" style={tableStyles.page}>
        <PECHeader />

        <View
          style={{
            ...tableStyles.titleText,
            textAlign: "center",
            marginHorizontal: 20,
            marginVertical: 16,
          }}
        >
          <Text>
            Performa for Booking OF Lecture Rooms by Clubs/ Society/NSS/Sports &amp; departments
          </Text>
        </View>

        <View style={{ marginHorizontal: 10, paddingLeft: 10, ...tableStyles.titleText }}>
          <Text>P/I Security</Text>
        </View>

        <View style={tableStyles.section}>
          <View style={tableStyles.table}>
            {rows.map((row, index, array) => {
              const isLast = index === array.length - 1;
              return (
                <View style={tableStyles.tableRow} key={row.label}>
                  <View
                    style={[
                      tableStyles.tableCol,
                      ...(isLast ? [tableStyles.lastRow] : []),
                    ]}
                  >
                    <Text style={tableStyles.tableCellMain}>{row.label}:</Text>
                  </View>
                  <View
                    style={[
                      tableStyles.tableCol,
                      tableStyles.lastCol,
                      ...(isLast ? [tableStyles.lastRow] : []),
                    ]}
                  >
                    <Text style={tableStyles.tableCell}>{row.value || ""}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          <View style={tableStyles.note}>
            <Text>
              Note: The undersigned takes full responsibility for any damage to the institute’s
              property in the above-mentioned rooms during the specified time.
            </Text>
            <Text style={{ marginTop: 16 }}>
              NOTE: Proper discipline will be maintained during practices/activity by everyone and
              secretary/ joint secretary are responsible for it.
            </Text>
            <Text style={{ marginTop: 16 }}>Any financial assistance required? (Yes/No)</Text>
          </View>

          <View style={tableStyles.signatureContainer}>
            <Text style={tableStyles.signature}>(Secretary/J. Secretary)</Text>
            <Text style={tableStyles.signature}>(CCS/CSTS)</Text>
          </View>

          <View style={tableStyles.signatureContainer}>
            <Text style={tableStyles.signature}>(Officer Incharge)</Text>
            <Text style={tableStyles.signature}>(ADSA)</Text>
            <Text style={tableStyles.signature}>(DSA)</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

export function AuditoriumPermissionDocument({
  formData,
}: {
  formData: AuditoriumPermissionPdfData;
}) {
  const rows = [
    {
      label: "Name of Club/Tech.Society/ NSS/NCC/Department/Others",
      value: formData.society,
    },
    { label: "Event Name", value: formData.eventName },
    {
      label: "Date & Time",
      value: `${formData.date ? `${formData.date}, ` : ""}${formData.time ?? ""}`.trim(),
    },
    ...(formData.additionalVenue?.trim()
      ? [{ label: "Additional Venue", value: formData.additionalVenue.trim() }]
      : []),
    { label: "Brief Event Description", value: formData.eventDescription },
  ];

  return (
    <Document>
      <Page size="A4" style={tableStyles.page}>
        <PECHeader
          middleText={
            "PUNJAB ENGINEERING COLLEGE\n(DEEMED TO BE UNIVERSITY)\nCHANDIGARH\nOFFICE OF DEAN STUDENT AFFAIRS"
          }
        />

        <View
          style={{
            ...tableStyles.titleText,
            textAlign: "center",
            marginHorizontal: 20,
            marginVertical: 16,
          }}
        >
          <Text>
            Performa for Booking of Auditorium by Clubs/Societies/NSS/NCC/Sports &amp; Departments
          </Text>
        </View>

        <View style={{ marginHorizontal: 10, paddingLeft: 10, ...tableStyles.titleText }}>
          <Text>Dean Student Affairs</Text>
        </View>

        <View style={tableStyles.section}>
          <View style={tableStyles.table}>
            {rows.map((row, index, array) => {
              const isLast = index === array.length - 1;
              return (
                <View style={tableStyles.tableRow} key={row.label}>
                  <View
                    style={[
                      tableStyles.tableCol,
                      ...(isLast ? [tableStyles.lastRow] : []),
                    ]}
                  >
                    <Text style={tableStyles.tableCellMain}>{row.label}:</Text>
                  </View>
                  <View
                    style={[
                      tableStyles.tableCol,
                      tableStyles.lastCol,
                      ...(isLast ? [tableStyles.lastRow] : []),
                    ]}
                  >
                    <Text style={tableStyles.tableCell}>{row.value || ""}</Text>
                  </View>
                </View>
              );
            })}
          </View>

          <View style={tableStyles.signatureContainer}>
            <Text style={tableStyles.signature}>(Name &amp; Signature of Secretary)</Text>
            <Text style={tableStyles.signature}>(Name &amp; Signature of Joint Secretary)</Text>
          </View>

          <View style={tableStyles.signatureContainer}>
            <Text style={tableStyles.signature}>(Signature of P/I)</Text>
            <Text style={tableStyles.signature}>(Name &amp; Signature of CCS/CSTS)</Text>
          </View>

          <View style={tableStyles.signatureContainer}>
            <Text style={tableStyles.signature}>(Signature Head CDGC)</Text>
          </View>

          <View
            style={{
              ...tableStyles.titleText,
              marginTop: 28,
              textDecoration: "none",
            }}
          >
            <Text>AVAILABLE / NOT AVAILABLE</Text>
          </View>

          <View style={tableStyles.note}>
            <Text>Dealing Assistant</Text>
            <Text>DSA office</Text>
          </View>

          <View style={{ ...tableStyles.note, marginTop: 14 }}>
            <Text>Copy to :</Text>
            <Text>1. Asst. Auditorium</Text>
            <Text>2. Concerned member.</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}

const letterStyles = StyleSheet.create({
  page: { padding: 36, fontSize: 11, fontFamily: "Times-Roman" },
  section: { marginBottom: 10 },
  row: {
    flexDirection: "row",
    justifyContent: "space-between",
    marginTop: 32,
  },
});

function formatLetterDate(date: string) {
  if (!date) return "";
  const parsed = new Date(date);
  if (Number.isNaN(parsed.getTime())) return date;
  return parsed.toLocaleDateString("en-GB", {
    day: "2-digit",
    month: "2-digit",
    year: "numeric",
  });
}

export function LetterDocument({ formData }: { formData: LetterPdfData }) {
  return (
    <Document>
      <Page size="A4" style={letterStyles.page}>
        <View style={letterStyles.section}>
          <Text>To,</Text>
          <Text style={{ marginBottom: 10 }}>{formData.receiver || ""}</Text>

          {formData.receiver2 ? (
            <>
              <Text>Through,</Text>
              <Text style={{ marginBottom: 10 }}>{formData.receiver2}</Text>
            </>
          ) : null}

          <Text style={{ marginBottom: 10 }}>
            Date: {formatLetterDate(formData.date)}
          </Text>
          <Text>Subject: {formData.subject || ""}</Text>
          <Text style={{ marginTop: 12 }}>Respected {formData.respected || ""},</Text>
          <Text style={{ marginTop: 10, textAlign: "justify", lineHeight: 1.5 }}>
            {formData.message || ""}
          </Text>

          <Text style={{ marginTop: 22 }}>Best Regards,</Text>

          <View style={letterStyles.row}>
            <Text style={{ textAlign: "left" }}>{formData.signatory1 || ""}</Text>
            <Text style={{ textAlign: "right" }}>{formData.signatory2 || ""}</Text>
          </View>
          <View style={letterStyles.row}>
            <Text style={{ textAlign: "left" }}>{formData.signatory3 || ""}</Text>
            <Text style={{ textAlign: "right" }}>{formData.signatory4 || ""}</Text>
          </View>
        </View>
      </Page>
    </Document>
  );
}
