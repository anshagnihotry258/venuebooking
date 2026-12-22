import { Image, StyleSheet, Text, View } from "@react-pdf/renderer";

const styles = StyleSheet.create({
  headerContainer: {
    display: "flex",
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingVertical: 14,
    paddingHorizontal: 20,
  },
  logoSection: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
  },
  middleSection: {
    display: "flex",
    alignItems: "center",
    justifyContent: "center",
    flex: 1,
    paddingHorizontal: 16,
  },
  headerText: {
    fontSize: 13,
    fontFamily: "Times-Bold",
    textAlign: "center",
    lineHeight: 1.45,
  },
});

export function PECHeader({
  middleText = "PUNJAB ENGINEERING COLLEGE\n(DEEMED TO BE UNIVERSITY)\nCHANDIGARH",
  leftLogo = { logo: "/pec_logo.png", width: 58, height: 38 },
  rightLogo = { logo: "/pec_seal.png", width: 58, height: 58 },
}: {
  middleText?: string | string[];
  leftLogo?: { logo: string; width: number; height: number };
  rightLogo?: { logo: string; width: number; height: number };
}) {
  const textLines = Array.isArray(middleText) ? middleText : middleText.split("\n");
  return (
    <View style={styles.headerContainer}>
      <View style={styles.logoSection}>
        <Image
          src={leftLogo.logo}
          style={{ width: leftLogo.width, height: leftLogo.height }}
        />
      </View>

      <View style={styles.middleSection}>
        {textLines.map((line, index) => (
          <Text key={index} style={styles.headerText}>
            {line}
          </Text>
        ))}
      </View>

      <View style={styles.logoSection}>
        <Image
          src={rightLogo.logo}
          style={{ width: rightLogo.width, height: rightLogo.height }}
        />
      </View>
    </View>
  );
}
