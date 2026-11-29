/**
 * Intake parser (specs §6.10). The examples are invented for development (Q-052 #7) — the team's 40 anonymised
 * messages (DEP-09, tests/fixtures/intake.jsonl) give the Definition-of-Done score via `npm run intake:eval`.
 * Hospitals and places below are test data only.
 */
import { describe, expect, it } from "vitest";

import { NO_REF_DATA, parseIntake, type IntakeRefData } from "./intakeParser";

const ref: IntakeRefData = {
  hospitals: [
    {
      _id: "h_cmch",
      nameEn: "Chittagong Medical College Hospital",
      nameBn: "চট্টগ্রাম মেডিকেল কলেজ হাসপাতাল",
      aliases: ["CMCH", "চমেক", "Chittagong Medical", "Medical"],
    },
    {
      _id: "h_park",
      nameEn: "Parkview Hospital",
      nameBn: "পার্কভিউ হাসপাতাল",
      aliases: ["Parkview", "পার্কভিউ"],
    },
    {
      _id: "h_metro_a",
      nameEn: "Metro Clinic North",
      nameBn: "মেট্রো ক্লিনিক উত্তর",
      aliases: ["Metro"],
    },
    {
      _id: "h_metro_b",
      nameEn: "Metro Clinic South",
      nameBn: "মেট্রো ক্লিনিক দক্ষিণ",
      aliases: ["Metro"],
    },
  ],
  districts: [
    {
      _id: "d_ctg",
      nameEn: "Chattogram",
      nameBn: "চট্টগ্রাম",
      divisionId: "v_ctg",
    },
    { _id: "d_dhk", nameEn: "Dhaka", nameBn: "ঢাকা", divisionId: "v_dhk" },
  ],
  upazilas: [
    {
      _id: "u_panch",
      nameEn: "Panchlaish",
      nameBn: "পাঁচলাইশ",
      districtId: "d_ctg",
    },
    {
      _id: "u_kot_ctg",
      nameEn: "Kotwali",
      nameBn: "কোতোয়ালী",
      districtId: "d_ctg",
    },
    {
      _id: "u_kot_dhk",
      nameEn: "Kotwali",
      nameBn: "কোতোয়ালী",
      districtId: "d_dhk",
    },
    {
      _id: "u_dbl",
      nameEn: "Double Mooring",
      nameBn: "ডবলমুরিং",
      districtId: "d_ctg",
    },
  ],
};

/** Thursday 3 Dec 2026, 10:00 in Dhaka (04:00 UTC). */
const NOW = Date.UTC(2026, 11, 3, 4, 0);
const parse = (text: string, data: IntakeRefData = ref) =>
  parseIntake(text, data, NOW);

describe("blood group", () => {
  it.each([
    ["B+", "B+"],
    ["b pos lagbe", "B+"],
    ["B positive", "B+"],
    ["o neg", "O-"],
    ["AB+ve", "AB+"],
    ["AB -ve urgent", "AB-"],
    ["A (+ve)", "A+"],
    ["0+ blood", "O+"],
    ["O+lagbe", "O+"],
    ["B negetive", "B-"],
    ["বি পজিটিভ", "B+"],
    ["ও নেগেটিভ", "O-"],
    ["এবি+ রক্ত", "AB+"],
    ["এ পজিটিভ", "A+"],
    ["বি পজেটিভের জন্য", "B+"],
    ["any group", "any"],
    ["যেকোনো গ্রুপ", "any"],
  ])("%j → %s", (text, group) => {
    expect(parse(text).fields.bloodGroup).toBe(group);
    expect(parse(text).confidence.bloodGroup).toBe("high");
  });

  it.each([
    "Ward B-12",
    "Bed A-4",
    "10+ years",
    "রক্ত ও প্লাটিলেট",
    "co-ordinate with about",
    "বিকাল ৪টায়",
  ])("no group in %j", (text) => {
    expect(parse(text).fields.bloodGroup).toBeUndefined();
  });

  it("two different groups: the first, marked low", () => {
    expect(parse("B+ or O+").fields.bloodGroup).toBe("B+");
    expect(parse("B+ or O+").confidence.bloodGroup).toBe("low");
    expect(parse("B+ ... B positive").confidence.bloodGroup).toBe("high");
  });
});

describe("units", () => {
  it.each([
    ["2 bag", 2],
    ["২ ব্যাগ", 2],
    ["two bags", 2],
    ["dui bag", 2],
    ["3bags", 3],
    ["১ব্যাগ", 1],
    ["দুই ব্যাগ", 2],
    ["4 units", 4],
    ["2 jon donor", 2],
    ["দুইজন রক্তদাতা", 2],
    ["10 bag", 10],
  ])("%j → %i", (text, units) => {
    expect(parse(text).fields.units).toBe(units);
  });

  it.each(["12 bags", "Ward 4", "0 bag", "bag"])("no units in %j", (text) => {
    expect(parse(text).fields.units).toBeUndefined();
  });

  it("two different numbers: the first, marked low", () => {
    expect(parse("2 bag, 3 bag").fields.units).toBe(2);
    expect(parse("2 bag, 3 bag").confidence.units).toBe("low");
  });
});

describe("platelets and dengue", () => {
  it.each([
    ["dengue, platelet lagbe", { isDengue: true, component: "platelets" }],
    ["ডেঙ্গু রোগী", { isDengue: true, component: "platelets" }],
    ["platelets needed", { component: "platelets" }],
    ["প্লাটিলেট লাগবে", { component: "platelets" }],
    ["dengue, but whole blood", { isDengue: true, component: "whole_blood" }],
    ["B+ blood", {}],
  ])("%j", (text, expected) => {
    const { fields } = parse(text);
    expect({ isDengue: fields.isDengue, component: fields.component }).toEqual({
      isDengue: undefined,
      component: undefined,
      ...expected,
    });
  });
});

describe("needed by (now: Thu 3 Dec 2026, 10:00 Dhaka)", () => {
  it.each([
    ["urgent", { mode: "now" }],
    ["এখনই দরকার", { mode: "now" }],
    ["জরুরি", { mode: "now" }],
    ["ekhoni lagbe", { mode: "now" }],
    ["ajke", { mode: "today" }],
    ["আজ", { mode: "today" }],
    ["today", { mode: "today" }],
    ["kal", { mode: "tomorrow" }],
    ["আগামীকাল", { mode: "tomorrow" }],
    ["tomorrow please", { mode: "tomorrow" }],
    ["kal sokal", { mode: "pick", date: "2026-12-04", time: "09:00" }],
    ["kal sokal 10 tay", { mode: "pick", date: "2026-12-04", time: "10:00" }],
    ["কাল সকাল ১০টায়", { mode: "pick", date: "2026-12-04", time: "10:00" }],
    ["কাল সকালে", { mode: "pick", date: "2026-12-04", time: "09:00" }],
    ["rat 10 tay", { mode: "pick", date: "2026-12-03", time: "22:00" }],
    ["আজ রাতে", { mode: "pick", date: "2026-12-03", time: "21:00" }],
    ["tonight", { mode: "pick", date: "2026-12-03", time: "21:00" }],
    ["at 3pm", { mode: "pick", date: "2026-12-03", time: "15:00" }],
    ["10:30 pm", { mode: "pick", date: "2026-12-03", time: "22:30" }],
    ["9 am", { mode: "pick", date: "2026-12-04", time: "09:00" }],
    ["bikal 4 tay", { mode: "pick", date: "2026-12-03", time: "16:00" }],
    ["3 tay", { mode: "pick", date: "2026-12-03", time: "15:00" }],
    ["porshu", { mode: "pick", date: "2026-12-05", time: "12:00" }],
    ["5/12", { mode: "pick", date: "2026-12-05", time: "12:00" }],
    ["5 December 3pm", { mode: "pick", date: "2026-12-05", time: "15:00" }],
    ["৫ ডিসেম্বর", { mode: "pick", date: "2026-12-05", time: "12:00" }],
    ["3/12", { mode: "today" }],
    ["4/12 sokal", { mode: "pick", date: "2026-12-04", time: "09:00" }],
    ["urgent, kal sokal", { mode: "pick", date: "2026-12-04", time: "09:00" }],
    ["aj sokal 8 tay", { mode: "now" }],
  ])("%j", (text, neededBy) => {
    expect(parse(text).fields.neededBy).toEqual(neededBy);
  });

  it.each(["B+ 2 bag", "29/11", "31/02", "ward 4, bed 12"])(
    "nothing in %j",
    (text) => {
      expect(parse(text).fields.neededBy).toBeUndefined();
    },
  );

  it('"Kal" inside a word is not a day: সকাল, বিকাল, kalo', () => {
    expect(parse("বিকালে").fields.neededBy).toEqual({
      mode: "pick",
      date: "2026-12-03",
      time: "16:00",
    });
    expect(parse("kalo").fields.neededBy).toBeUndefined();
  });
});

describe("hospital and area (from the hospitals and places tables)", () => {
  it.each([
    ["CMCH e", "h_cmch"],
    ["চমেকে ভর্তি", "h_cmch"],
    ["Chittagong Medical College Hospital", "h_cmch"],
    ["c.m.c.h", "h_cmch"],
    ["medical e", "h_cmch"],
    ["Parkview hospital", "h_park"],
    ["পার্কভিউ হাসপাতালে", "h_park"],
  ])("%j → %s", (text, id) => {
    const result = parse(text);
    expect(result.fields.hospitalId).toBe(id);
    expect(result.hospitalCandidates).toEqual([id]);
  });

  it("two hospitals with the same short name: no choice, both offered", () => {
    const result = parse("Metro te");
    expect(result.fields.hospitalId).toBeUndefined();
    expect(result.hospitalCandidates).toEqual(["h_metro_a", "h_metro_b"]);
    expect(result.missing).toContain("place");
  });

  it("a thana when no hospital is named", () => {
    expect(parse("Panchlaish e").fields).toMatchObject({
      upazilaId: "u_panch",
      districtId: "d_ctg",
      divisionId: "v_ctg",
      placeText: "Panchlaish",
    });
    expect(parse("পাঁচলাইশে বাসা").fields).toMatchObject({
      upazilaId: "u_panch",
      placeText: "পাঁচলাইশ",
    });
    expect(parse("Double Mooring").fields.upazilaId).toBe("u_dbl");
  });

  it("a thana name in two districts needs the district too", () => {
    expect(parse("Kotwali").fields.upazilaId).toBeUndefined();
    expect(parse("Kotwali, Chattogram").fields).toMatchObject({
      upazilaId: "u_kot_ctg",
      districtId: "d_ctg",
    });
  });

  it("a hospital wins over a thana; nothing without reference data (the device)", () => {
    const both = parse("CMCH, Panchlaish");
    expect(both.fields.hospitalId).toBe("h_cmch");
    expect(both.fields.upazilaId).toBeUndefined();
    expect(parse("CMCH e", NO_REF_DATA).fields.hospitalId).toBeUndefined();
  });
});

describe("contact number (by code, never by AI)", () => {
  it("the first mobile number in the text, stored form", () => {
    expect(parse("call 01712-345678 or 01812345678").fields.contactPhone).toBe(
      "+8801712345678",
    );
    expect(parse("যোগাযোগ: ০১৯১২৩৪৫৬৭৮").fields.contactPhone).toBe(
      "+8801912345678",
    );
    expect(parse("no number").fields.contactPhone).toBeUndefined();
  });

  it("digits of a phone number are never read as units, groups or dates", () => {
    const { fields } = parse("01712-345678, 01812.345.678");
    expect(fields).toEqual({ contactPhone: "+8801712345678" });
  });
});

describe("whole messages", () => {
  it("the form placeholder, in Banglish and Bangla", () => {
    for (const text of [
      "2 bag B+ lagbe kal sokal CMCH e",
      "কাল সকালে চমেকে ২ ব্যাগ বি পজিটিভ লাগবে",
    ]) {
      const result = parse(text);
      expect(result.fields).toEqual({
        bloodGroup: "B+",
        units: 2,
        neededBy: { mode: "pick", date: "2026-12-04", time: "09:00" },
        hospitalId: "h_cmch",
      });
      expect(result.missing).toEqual([]);
    }
  });

  it("a pasted post", () => {
    const result = parse(
      "URGENT!! O negative blood needed\nPatient: [removed]\nHospital: Parkview\n2 bags, today\nContact: 01812345678",
    );
    expect(result.fields).toEqual({
      bloodGroup: "O-",
      units: 2,
      neededBy: { mode: "today" },
      hospitalId: "h_park",
      contactPhone: "+8801812345678",
    });
    expect(result.missing).toEqual([]);
  });

  it("lists the required fields it could not find", () => {
    expect(parse("B+ 2 bag").missing).toEqual(["place", "neededBy"]);
    expect(parse("").missing).toEqual(["bloodGroup", "place", "neededBy"]);
    expect(parse("dengue, CMCH, ajke").missing).toEqual(["bloodGroup"]);
  });
});

describe("needed by — the other branches", () => {
  it.each([
    ["dupur 2 tay", { mode: "pick", date: "2026-12-03", time: "14:00" }],
    ["দুপুরে", { mode: "pick", date: "2026-12-03", time: "13:00" }],
    ["dupur 12 tay", { mode: "pick", date: "2026-12-03", time: "12:00" }],
    ["sondhay", { mode: "pick", date: "2026-12-03", time: "18:00" }],
    ["সন্ধ্যা ৭টায়", { mode: "pick", date: "2026-12-03", time: "19:00" }],
    ["rat 2 tay", { mode: "pick", date: "2026-12-04", time: "02:00" }],
    ["rat 12 tay", { mode: "pick", date: "2026-12-04", time: "00:00" }],
    ["rat 10 ta", { mode: "pick", date: "2026-12-03", time: "22:00" }],
    ["kal 12 tay", { mode: "pick", date: "2026-12-04", time: "12:00" }],
    ["kal 18:30", { mode: "pick", date: "2026-12-04", time: "18:30" }],
    ["kal 0:30", { mode: "pick", date: "2026-12-04", time: "00:30" }],
    ["8 tay", { mode: "pick", date: "2026-12-03", time: "20:00" }],
    ["৯টা বাজে", { mode: "pick", date: "2026-12-03", time: "21:00" }],
    ["12 pm", { mode: "pick", date: "2026-12-03", time: "12:00" }],
    ["aj ekhoni", { mode: "now" }],
    ["day after tomorrow", { mode: "pick", date: "2026-12-05", time: "12:00" }],
    ["December 5", { mode: "pick", date: "2026-12-05", time: "12:00" }],
    ["৫ই ডিসেম্বর সকালে", { mode: "pick", date: "2026-12-05", time: "09:00" }],
    ["5/12/2026", { mode: "pick", date: "2026-12-05", time: "12:00" }],
    ["5-12-26 bikal", { mode: "pick", date: "2026-12-05", time: "16:00" }],
    ["4/12", { mode: "tomorrow" }],
    ["3/12 ekhoni", { mode: "now" }],
    ["1/1", { mode: "pick", date: "2027-01-01", time: "12:00" }],
    ["sondhar dike", { mode: "pick", date: "2026-12-03", time: "18:00" }],
  ])("%j", (text, neededBy) => {
    expect(parse(text).fields.neededBy).toEqual(neededBy);
  });

  it.each([
    "2 ta lagbe",
    "13 pm",
    "25 tay",
    "10:75",
    "1/12/2026",
    "1/12/2026 sokal",
    "10/1",
    "2/1",
    "31 june",
    "29/2",
  ])("nothing in %j", (text) => {
    expect(parse(text).fields.neededBy).toBeUndefined();
  });

  it("a time that could be morning or evening, and two different days, are marked low", () => {
    expect(parse("3 tay").confidence.neededBy).toBe("low");
    expect(parse("3pm").confidence.neededBy).toBe("high");
    expect(parse("kal, porshu").confidence.neededBy).toBe("low");
    expect(parse("kal sokal").confidence.neededBy).toBe("high");
  });
});

describe("the other fields — remaining branches", () => {
  it("whole blood in Bangla; platelets first then whole blood is low", () => {
    expect(parse("হোল ব্লাড").fields.component).toBe("whole_blood");
    expect(parse("platelets, whole blood").fields.component).toBe("platelets");
    expect(parse("platelets, whole blood").confidence.component).toBe("low");
  });

  it("two numbers: the contact is the first, marked low", () => {
    expect(parse("01712345678, 01812345678").confidence.contactPhone).toBe(
      "low",
    );
    expect(parse("01712345678").confidence.contactPhone).toBe("high");
  });

  it("only a district: district and division, the place still missing", () => {
    const result = parse("Chattogram");
    expect(result.fields).toEqual({ divisionId: "v_ctg", districtId: "d_ctg" });
    expect(result.missing).toContain("place");
  });

  it("a thana from another district than the one named: only the district", () => {
    expect(parse("Panchlaish, Dhaka").fields).toEqual({
      divisionId: "v_dhk",
      districtId: "d_dhk",
    });
  });

  it("a thana whose district is not in the list, or with too short a name", () => {
    const data: IntakeRefData = {
      hospitals: [{ _id: "h_x", nameEn: "X", nameBn: "এক্স", aliases: [" "] }],
      districts: [],
      upazilas: [
        { _id: "u_ab", nameEn: "Ab", nameBn: "অব", districtId: "d_gone" },
      ],
    };
    expect(parse("Ab", data).fields).toEqual({
      districtId: "d_gone",
      upazilaId: "u_ab",
    });
    expect(parse("Ab", data).missing).toContain("place");
    expect(parse("X", data).hospitalCandidates).toEqual([]);
  });

  it("the same reference data is read once (cache) and gives the same answer", () => {
    expect(parse("CMCH").fields.hospitalId).toBe("h_cmch");
    expect(parse("CMCH").fields.hospitalId).toBe("h_cmch");
  });
});
