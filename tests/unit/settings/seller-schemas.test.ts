import { describe, expect, test } from "vitest";

import { formatCuit, isValidCuit } from "@/lib/cuit";
import {
  DATA_FISCAL_HINT,
  INVALID_CUIT,
  extractDataFiscalUrl,
  sellerDetailsInput,
} from "@/modules/settings/schemas";

// RF-29, #246.

const base = {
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
      const parsed = sellerDetailsInput.parse({
        ...base,
        sellerTaxId: written,
      });
      expect(parsed.sellerTaxId).toBe("20123456786");
    }
  });

  test("con el dígito verificador mal, el formulario lo dice", () => {
    const result = sellerDetailsInput.safeParse({
      ...base,
      sellerTaxId: "20-12345678-5",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(INVALID_CUIT);
  });
});

describe("la razón social y el domicilio", () => {
  test("son obligatorios", () => {
    const result = sellerDetailsInput.safeParse({
      ...base,
      sellerName: "  ",
      sellerAddress: "",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues.map((i) => i.path[0])).toEqual([
      "sellerName",
      "sellerAddress",
    ]);
  });

  test("no pasan de 200 caracteres", () => {
    const result = sellerDetailsInput.safeParse({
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
    expect(sellerDetailsInput.parse(base).dataFiscalUrl).toBeNull();
  });

  test("del formulario se guarda solo el enlace", () => {
    const parsed = sellerDetailsInput.parse({
      ...base,
      dataFiscalUrl: ARCA_HTML,
    });
    expect(parsed.dataFiscalUrl).toBe("http://qr.afip.gob.ar/?qr=AbC_123-x");
  });

  test("si no hay enlace, el formulario lo dice", () => {
    const result = sellerDetailsInput.safeParse({
      ...base,
      dataFiscalUrl: "<a href='https://evil.com'>x</a>",
    });
    expect(result.success).toBe(false);
    expect(result.error?.issues[0].message).toBe(DATA_FISCAL_HINT);
  });
});
