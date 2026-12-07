import axios from "axios";
import { getLoanProducts } from "./loanProducts";

function getBankCode() {
  const envBankCode = process.env.NEXT_PUBLIC_BANK_CODE?.trim();
  if (envBankCode) return envBankCode;

  if (typeof window !== "undefined") {
    try {
      const authData = JSON.parse(window.localStorage.getItem("authData") || "{}");
      const bankCode = authData?.bankCode
        || authData?.bank_code
        || authData?.user?.bankCode
        || authData?.user?.bank_code;
      if (typeof bankCode === "string" && bankCode.trim()) return bankCode.trim();
    } catch {
      return "";
    }
  }

  return "";
}

function getRequestHeaders() {
  const storedAuthData = window.localStorage.getItem("authData");
  if (!storedAuthData) {
    throw new Error("Your session is unavailable. Please sign in again.");
  }

  let authData;
  try {
    authData = JSON.parse(storedAuthData);
  } catch {
    throw new Error("Your session is invalid. Please sign in again.");
  }

  if (!authData?.accessToken) {
    throw new Error("Your session has expired. Please sign in again.");
  }

  const bankCode = getBankCode();
  return {
    Accept: "application/json",
    "Content-Type": "application/json",
    Authorization: `Bearer ${authData.accessToken}`,
    ...(bankCode ? { "X-Bank-Code": bankCode } : {}),
  };
}

function getRows(result) {
  const data = result?.data !== undefined ? result.data : result;
  const rows = [
    data,
    data?.items,
    data?.products,
    data?.records,
    data?.content,
    result?.items,
    result?.products,
    result?.records,
    result?.content,
  ].find(Array.isArray);

  if (!rows) {
    throw new Error("The backend returned an unsupported gold rate response.");
  }
  return rows;
}

function normalizeGoldRateMaster(master, masterIndex, fallbackId) {
  const rateRows = master.rates
    ?? master.rateDetails
    ?? master.rate_details
    ?? master.purityRates
    ?? master.purity_rates;

  if (!Array.isArray(rateRows)) {
    throw new Error("The backend returned a gold rate master without rate rows.");
  }

  return {
    id: String(master.id ?? master.goldRateId ?? master.gold_rate_id ?? fallbackId ?? `gold-rate-${masterIndex}`),
    productCode: String(master.productCode ?? master.product_code ?? ""),
    effectiveDate: String(master.effectiveDate ?? master.effective_date ?? ""),
    rates: rateRows.map((rate, rateIndex) => ({
      id: rateIndex + 1,
      purityCarat: String(rate.purityCarat ?? rate.purity_carat ?? rate.assessedPurityCarat ?? rate.assessed_purity_carat ?? ""),
      netWeight: String(rate.netWeight ?? rate.net_weight ?? ""),
      rate: String(rate.rate ?? rate.goldRate ?? rate.gold_rate ?? ""),
      marginPercent: String(rate.marginPercent ?? rate.margin_percent ?? ""),
    })),
  };
}

function getErrorMessage(error, fallback) {
  if (axios.isAxiosError(error)) {
    const message = error.response?.data?.message || error.response?.data?.error;
    if (typeof message === "string" && message.trim()) return message;
    if (!error.response) return "Unable to reach the gold rate service. Check your connection and try again.";
  }
  return error instanceof Error ? error.message : fallback;
}

async function requestGoldRateApi(method, path, data, signal, params) {
  try {
    const response = await axios({
      method,
      url: `/api/gold-rate-proxy${path}`,
      data,
      signal,
      params,
      headers: getRequestHeaders(),
    });

    if (response.data?.success === false) {
      throw new Error(response.data.message || response.data.error || "The gold rate request failed.");
    }

    return response.data;
  } catch (error) {
    throw new Error(getErrorMessage(error, "The gold rate request failed."));
  }
}

export async function getGoldRateMasters(signal) {
  const result = await requestGoldRateApi("GET", "/gold-rates", undefined, signal);
  return getRows(result).map((master, index) => normalizeGoldRateMaster(master, index));
}

export async function getGoldRateMasterById(id, signal) {
  const result = await requestGoldRateApi(
    "GET",
    `/gold-rates/${encodeURIComponent(id)}`,
    undefined,
    signal,
  );
  const master = result?.data !== undefined ? result.data : result;
  return normalizeGoldRateMaster(master, 0, id);
}

export async function createGoldRateMaster(master) {
  return requestGoldRateApi("POST", "/gold-rates", master);
}

export async function getGoldRateProducts(signal) {
  return (await getLoanProducts(signal))
    .filter((product) => product.code && product.name.toLowerCase().includes("gold"))
    .map(({ id, code, name }) => ({ id, code, name }));
}