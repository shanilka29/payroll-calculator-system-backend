import { fileURLToPath } from "url";
import path from "path";
import fs from "fs";
import PDFDocument from "pdfkit";
import db from "../init/mysqlConnection.js";
import logger from "../logger/logger.js";

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

//get user email
const getUserEmail = (req) => req.user?.email || "UNKNOWN_USER";

export async function calculateSalary(req, res) {
  try {
    const {
      employee_id,
      base_salary,
      allowance,
      deductions,
      overtime_hours,
      overtime_rate,
    } = req.body;

    logger.info(
      `SALARY_CALC_ATTEMPT | BY: ${getUserEmail(req)} | EMP_ID: ${employee_id}`
    );

    const net_salary =
      Number(base_salary) +
      Number(allowance) +
      Number(overtime_hours) * Number(overtime_rate) -
      Number(deductions);

    await db.query(
      "INSERT INTO salaries (employee_id, base_salary, allowance, deductions, overtime_hours, overtime_rate, net_salary) VALUES (?, ?, ?, ?, ?, ?, ?)",
      [
        employee_id,
        base_salary,
        allowance,
        deductions,
        overtime_hours,
        overtime_rate,
        net_salary,
      ]
    );

    logger.info(
      `SALARY_CALC_SUCCESS | BY: ${getUserEmail(req)} | EMP_ID: ${employee_id} | NET_SALARY: ${net_salary}`
    );

    res.status(201).json({
      message: "Salary calculated successfully",
      net_salary,
    });
  } catch (error) {
    logger.error(
      `SALARY_CALC_ERROR | BY: ${getUserEmail(req)} | ${error.message}`
    );
    return res.status(500).json({ message: error.message });
  }
}

export async function getAllSalaries(req, res) {
  try {
    logger.info(`GET_ALL_SALARIES | BY: ${getUserEmail(req)}`);

    const [salaries] = await db.query(
      "SELECT id, employee_id, base_salary, allowance, deductions, overtime_hours, overtime_rate, net_salary FROM salaries"
    );

    if (salaries.length === 0) {
      logger.warn(`GET_ALL_SALARIES_EMPTY | BY: ${getUserEmail(req)}`);
      return res.status(404).json("No salary records found");
    }

    logger.info(
      `GET_ALL_SALARIES_SUCCESS | BY: ${getUserEmail(req)} | COUNT: ${salaries.length}`
    );

    return res.status(200).json({ userSalaries: salaries });
  } catch (error) {
    logger.error(
      `GET_ALL_SALARIES_ERROR | BY: ${getUserEmail(req)} | ${error.message}`
    );
    return res.status(500).json({ message: error.message });
  }
}

export async function updateSalary(req, res) {
  try {
    const { base_salary, allowance, deductions, overtime_hours, overtime_rate, net_salary } = req.body;
    const id = req.params.id;

    logger.info(`UPDATE_SALARY_ATTEMPT | BY: ${getUserEmail(req)} | SALARY_ID: ${id}`);

    const [user] = await db.query("SELECT * FROM salaries WHERE id = ?", [id]);

    if (user.length === 0) {
      logger.warn(`UPDATE_SALARY_NOT_FOUND | BY: ${getUserEmail(req)} | SALARY_ID: ${id}`);
      return res.status(404).json("Salary not found");
    }

    await db.query(
      "UPDATE salaries SET base_salary = ?, allowance = ?, deductions = ?, overtime_hours = ?, overtime_rate = ?, net_salary = ? WHERE id = ?",
      [base_salary, allowance, deductions, overtime_hours, overtime_rate, net_salary, id]
    );

    logger.info(`UPDATE_SALARY_SUCCESS | BY: ${getUserEmail(req)} | SALARY_ID: ${id}`);

    return res.status(200).json("Salary updated successfully");
  } catch (error) {
    logger.error(`UPDATE_SALARY_ERROR | BY: ${getUserEmail(req)} | SALARY_ID: ${req.params.id} | ${error.message}`);
    return res.status(500).json({ message: error.message });
  }
}

export async function deleteSalary(req, res) {
  try {
    const id = req.params.id;

    logger.info(`DELETE_SALARY_ATTEMPT | BY: ${getUserEmail(req)} | SALARY_ID: ${id}`);

    const [user] = await db.query("SELECT * FROM salaries WHERE id = ?", [id]);

    if (user.length === 0) {
      logger.warn(`DELETE_SALARY_NOT_FOUND | SALARY_ID: ${id}`);
      return res.status(404).json("Salary not found");
    }

    await db.query("DELETE FROM salaries WHERE id = ?", [id]);

    logger.info(`DELETE_SALARY_SUCCESS | BY: ${getUserEmail(req)} | SALARY_ID: ${id}`);

    return res.status(200).json("Salary deleted successfully");
  } catch (error) {
    logger.error(`DELETE_SALARY_ERROR | BY: ${getUserEmail(req)} | SALARY_ID: ${req.params.id} | ${error.message}`);
    return res.status(500).json({ message: error.message });
  }
}

export async function getSalaryWithUser(req, res) {
  try {
    const { salaryId } = req.params;

    logger.info(`GET_SALARY_DETAILS_ATTEMPT | BY: ${getUserEmail(req)} | SALARY_ID: ${salaryId}`);

    const [salary] = await db.query("SELECT * FROM salaries WHERE id = ?", [salaryId]);

    if (salary.length === 0) {
      logger.warn(`GET_SALARY_DETAILS_NOT_FOUND | SALARY_ID: ${salaryId}`);
      return res.status(404).json("Salary not found");
    }

    const employeeId = salary[0].employee_id;

    const [user] = await db.query("SELECT * FROM register WHERE id = ?", [employeeId]);

    if (user.length === 0) {
      logger.warn(`GET_SALARY_USER_NOT_FOUND | EMP_ID: ${employeeId}`);
      return res.status(404).json("Employee not found");
    }

    logger.info(
      `GET_SALARY_DETAILS_SUCCESS | BY: ${getUserEmail(req)} | SALARY_ID: ${salaryId} | EMP_ID: ${employeeId}`
    );

    return res.status(200).json({
      salary: salary[0],
      user: user[0],
    });

  } catch (error) {
    logger.error(`GET_SALARY_DETAILS_ERROR | BY: ${getUserEmail(req)} | ${error.message}`);
    return res.status(500).json({ message: error.message });
  }
}

export async function generateSalaryPDF(req, res) {
  try {
    const { salaryId } = req.params;

    logger.info(`PDF_GENERATE_ATTEMPT | BY: ${getUserEmail(req)} | SALARY_ID: ${salaryId}`);

    const [salary] = await db.query("SELECT * FROM salaries WHERE id = ?", [salaryId]);

    if (salary.length === 0) {
      logger.warn(`PDF_GENERATE_SALARY_NOT_FOUND | SALARY_ID: ${salaryId}`);
      return res.status(404).json("Salary not found");
    }

    const employeeId = salary[0].employee_id;

    const [user] = await db.query("SELECT * FROM register WHERE id = ?", [employeeId]);

    if (user.length === 0) {
      logger.warn(`PDF_GENERATE_USER_NOT_FOUND | EMP_ID: ${employeeId}`);
      return res.status(404).json("Employee not found");
    }

    const dir = path.join(__dirname, "..", "uploads", "reports");
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });

    const fileName = `salary_report_${salaryId}_${Date.now()}.pdf`;
    const filePath = path.join(dir, fileName);

    const doc = new PDFDocument();
    const writeStream = fs.createWriteStream(filePath);
    doc.pipe(writeStream);

    doc.fontSize(22).text("Salary Report", { align: "center" });
    doc.moveDown();
    doc.fontSize(14).text(`Employee Name: ${user[0].name}`);
    doc.text(`Employee ID: ${employeeId}`);
    doc.text(`Base Salary: ${salary[0].base_salary}`);
    doc.text(`Allowance: ${salary[0].allowance}`);
    doc.text(`Deductions: ${salary[0].deductions}`);
    doc.text(`Overtime Hours: ${salary[0].overtime_hours}`);
    doc.text(`Overtime Rate: ${salary[0].overtime_rate}`);
    doc.text(`Net Salary: ${salary[0].net_salary}`);

    doc.end();

    writeStream.on("finish", async () => {
      await db.query(
        "INSERT INTO salary_reports (employee_id, salary_id, file_path) VALUES (?, ?, ?)",
        [employeeId, salaryId, `/uploads/reports/${fileName}`]
      );

      logger.info(
        `PDF_GENERATE_SUCCESS | BY: ${getUserEmail(req)} | SALARY_ID: ${salaryId} | FILE: ${fileName}`
      );

      return res.status(200).json({
        message: "PDF Generated Successfully",
        file_path: `/uploads/reports/${fileName}`,
      });
    });

    writeStream.on("error", (err) => {
      logger.error(`PDF_WRITE_ERROR | ${err.message}`);
      return res.status(500).json({ message: "Failed to generate PDF" });
    });

  } catch (error) {
    logger.error(`PDF_GENERATE_ERROR | BY: ${getUserEmail(req)} | ${error.message}`);
    return res.status(500).json({ message: error.message });
  }
}

export async function getMySalary(req, res) {
  try {
    const userId = req.user.id;

    logger.info(`GET_MY_SALARY_ATTEMPT | USER_ID: ${userId}`);

    const [salary] = await db.query("SELECT * FROM salaries WHERE employee_id = ?", [userId]);

    if (salary.length === 0) {
      logger.warn(`GET_MY_SALARY_NOT_FOUND | USER_ID: ${userId}`);
      return res.status(404).json("No salary record found");
    }

    const [user] = await db.query("SELECT * FROM register WHERE id = ?", [userId]);

    logger.info(`GET_MY_SALARY_SUCCESS | USER_ID: ${userId}`);

    return res.status(200).json({ salary: salary[0], user: user[0] });

  } catch (error) {
    logger.error(`GET_MY_SALARY_ERROR | USER_ID: ${req.user.id} | ${error.message}`);
    return res.status(500).json({ message: error.message });
  }
}

export async function downloadMySalaryPDF(req, res) {
  try {
    const userId = req.user.id;

    const [salary_report] = await db.query(
      "SELECT * FROM salary_reports WHERE employee_id = ?",
      [userId]
    );

    if (salary_report.length === 0) {
      return res.status(404).json("No salary PDF found");
    }

    const filePath = path.join(__dirname, "..", salary_report[0].file_path);

    if (!fs.existsSync(filePath)) {
      return res.status(404).json("Salary PDF file not found on server");
    }

    return res.download(filePath);
  } catch (error) {
    return res.status(500).json({ message: error.message });
  }
}

