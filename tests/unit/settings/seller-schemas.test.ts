import { describe, expect, test } from "vitest";

import { formatCuit, isValidCuit } from "@/lib/cuit";
import {
  DATA_FISCAL_HINT,
  INVALID_CUIT,
  extractDataFiscalUrl,
  siteSettingsInput,
} from "@/modules/settings/schemas";

// RF-20 y RF-29, #246: quién vende se guarda con la configuración.

const base = {
  whatsappNumber: "11 5555 5555",
  adminNotificationEmail: "ventas@anavende.com.ar",
  lowStockThreshold: 3,
  sellerName: "Ana Vende",
  sellerTaxId: "20-12345678-6",
  sellerAddress: "San Martín 100, Viedma",
  dataFiscalUrl: "",
};

const ARCA_HTML = `<a href="http://qr.afip.gob.ar/?qr=AbC_123-x" target="_F960AFIPInfo"><img src="http://www.afip.gob.ar/images/f960/DATAWEB.jpg" border="0"></a>`;

describe("el CUIT", () => {
  test("acepta uno con el dígito verificador correcto", () => {
    expect(isValidCuit("20123456786")).toBe(true);
  });

  test("rechaza uno con el dígito verificador mal", () => {
    expect(isValidCuit("20123456785")).toBe(false);
  });

  test("rechaza uno que no tiene 11 dígitos", () => {
    expect(isValidCuit("2012345678")).toBe(false);
  });

  test("se muestra con sus guiones", () => {
    expect(formatCuit("20123456786")).toBe("20-12345678-6");
  });

  test("se guarda en sus 11 dígitos, se escriba con guiones o con espacios", () => {
    for (const written of ["20-12345678-6", "20 12345678 6", " 20123456786 "]) {
      const parsed = siteSettingsInput.parse({
        ...base,
        sellerTaxId: written,
      });
      expect(parsed.sellerTaxId).toBe("20123456786");
    }
  });

  test("con el dígito verificador mal, el formulario lo dice", () => {
    const result = siteSettingsInput.safeParse({
      ...base,
      sellerTaxId: "20-12345678-5",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(INVALID_CUIT);
  });
});

describe("quién vende: los tres datos o ninguno", () => {
  test("vacío se guarda: la configuración no espera a quién vende", () => {
    const parsed = siteSettingsInput.parse({
      ...base,
      sellerName: "",
      sellerTaxId: "",
      sellerAddress: " ",
    });
    expect(parsed).toMatchObject({
      sellerName: null,
      sellerTaxId: null,
      sellerAddress: null,
      dataFiscalUrl: null,
    });
  });

  test("sin nombrarlos también: un envío viejo sigue valiendo", () => {
    const { sellerName, sellerTaxId, sellerAddress, dataFiscalUrl, ...rest } =
      base;
    void [sellerName, sellerTaxId, sellerAddress, dataFiscalUrl];
    expect(siteSettingsInput.parse(rest).sellerName).toBeNull();
  });

  test("con uno solo, pide los otros dos", () => {
    const result = siteSettingsInput.safeParse({
      ...base,
      sellerTaxId: "",
      sellerAddress: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => [i.path[0], i.message])).toEqual([
      ["sellerTaxId", "Escribí el CUIT."],
      ["sellerAddress", "Escribí el domicilio."],
    ]);
  });

  test("con el CUIT solo, pide la razón social y el domicilio", () => {
    const result = siteSettingsInput.safeParse({
      ...base,
      sellerName: "",
      sellerAddress: "",
    });
    expect(result.error?.issues.map((i) => i.path[0])).toEqual([
      "sellerName",
      "sellerAddress",
    ]);
  });

  test("Data Fiscal solo no obliga a cargar los otros", () => {
    const parsed = siteSettingsInput.parse({
      ...base,
      sellerName: "",
      sellerTaxId: "",
      sellerAddress: "",
      dataFiscalUrl: "qr.afip.gob.ar/?qr=AbC",
    });
    expect(parsed.dataFiscalUrl).toBe("http://qr.afip.gob.ar/?qr=AbC");
  });

  test("no pasan de 200 caracteres", () => {
    const result = siteSettingsInput.safeParse({
      ...base,
      sellerAddress: "a".repeat(201),
    });
    expect(result.success).toBe(false);
  });
});

describe("el enlace de Data Fiscal", () => {
  test("sale del HTML que da ARCA", () => {
    expect(extractDataFiscalUrl(ARCA_HTML)).toBe(
      "http://qr.afip.gob.ar/?qr=AbC_123-x",
    );
  });

  test("sale del HTML con comillas simples", () => {
    expect(extractDataFiscalUrl(ARCA_HTML.replaceAll('"', "'"))).toBe(
      "http://qr.afip.gob.ar/?qr=AbC_123-x",
    );
  });

  test("se acepta el enlace solo, con o sin http", () => {
    expect(extractDataFiscalUrl(" https://qr.afip.gob.ar/?qr=AbC_123-x ")).toBe(
      "https://qr.afip.gob.ar/?qr=AbC_123-x",
    );
    expect(extractDataFiscalUrl("qr.afip.gob.ar/?qr=AbC_123-x")).toBe(
      "http://qr.afip.gob.ar/?qr=AbC_123-x",
    );
  });

  test("conserva el código entero, con las comas del final que pone ARCA", () => {
    expect(
      extractDataFiscalUrl(
        `<a href="http://qr.afip.gob.ar/?qr=Xd2-r7-DRF3a1tsT1Dw3Fw,," target="_F960AFIPInfo"><img src="x"></a>`,
      ),
    ).toBe("http://qr.afip.gob.ar/?qr=Xd2-r7-DRF3a1tsT1Dw3Fw,,");
  });

  test("no corta un código con caracteres que no conoce: lo rechaza", () => {
    for (const input of [
      `<a href="http://qr.afip.gob.ar/?qr=Ab+cD/eF,,">x</a>`,
      "http://qr.afip.gob.ar/?qr=Ab%2BcD",
      "qr.afip.gob.ar/?qr=Ab/cD",
    ]) {
      expect(extractDataFiscalUrl(input)).toBeNull();
    }
  });

  test("el código termina en la comilla, en otro parámetro o en un espacio", () => {
    expect(extractDataFiscalUrl("http://qr.afip.gob.ar/?qr=AbC&x=1")).toBe(
      "http://qr.afip.gob.ar/?qr=AbC",
    );
    expect(extractDataFiscalUrl("ver qr.afip.gob.ar/?qr=AbC,, gracias")).toBe(
      "http://qr.afip.gob.ar/?qr=AbC,,",
    );
  });

  test("rechaza lo que no es de qr.afip.gob.ar", () => {
    for (const input of [
      "https://qr.afip.gob.ar.evil.com/?qr=x",
      "https://evil.com/qr.afip.gob.ar/?qr=x",
      "javascript:alert(1)",
      "https://qr.afip.gob.ar/",
      "hola",
    ]) {
      expect(extractDataFiscalUrl(input)).toBeNull();
    }
  });

  test("vacío no es un error: Data Fiscal es opcional", () => {
    expect(siteSettingsInput.parse(base).dataFiscalUrl).toBeNull();
  });

  test("del formulario se guarda solo el enlace", () => {
    const parsed = siteSettingsInput.parse({
      ...base,
      dataFiscalUrl: ARCA_HTML,
    });
    expect(parsed.dataFiscalUrl).toBe("http://qr.afip.gob.ar/?qr=AbC_123-x");
  });

  test("si no hay enlace, el formulario lo dice", () => {
    const result = siteSettingsInput.safeParse({
      ...base,
      dataFiscalUrl: "<a href='https://evil.com'>x</a>",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(DATA_FISCAL_HINT);
  });
});
