sap.ui.define([], function () {
    "use strict";

    /**
     * DataAggregator utility class for aggregating and calculating KPIs
     * from material planning data according to Sales & Demand Analysis Report specification
     */
    return function () {

        /**
         * Step 1: Identify Material Master List
         * Filter materials based on selection criteria
         * @param {Array} aSalesData - Sales data from YY1_SALESDATA
         * @param {Object} oFilters - Filter criteria (materialRange, dateRange, productType)
         * @returns {Array} Array of unique material IDs
         */
        this.identifyMaterialMasterList = function (aSalesData, oFilters) {
            if (!aSalesData || aSalesData.length === 0) {
                return [];
            }

            var oMaterialMap = {};
            var aMaterialList = [];

            aSalesData.forEach(function (oRecord) {
                // Filter by Product Type (FERT for Finished Goods)
                if (oFilters.productType && oRecord.ProductType !== oFilters.productType) {
                    return;
                }

                // Filter by Goods Movement Type (601 for Sales)
                if (oRecord.GoodsMovementType !== "601") {
                    return;
                }

                // Filter by Material Range
                if (oFilters.materialFrom && oRecord.Material < oFilters.materialFrom) {
                    return;
                }
                if (oFilters.materialTo && oRecord.Material > oFilters.materialTo) {
                    return;
                }

                // Filter by Date Range
                if (oFilters.dateFrom || oFilters.dateTo) {
                    var oPostingDate = oRecord.PostingDate ? new Date(oRecord.PostingDate) : null;
                    if (!oPostingDate) {
                        return;
                    }
                    if (oFilters.dateFrom && oPostingDate < oFilters.dateFrom) {
                        return;
                    }
                    if (oFilters.dateTo && oPostingDate > oFilters.dateTo) {
                        return;
                    }
                }

                // Add to unique material list
                if (oRecord.Material && !oMaterialMap[oRecord.Material]) {
                    oMaterialMap[oRecord.Material] = true;
                    aMaterialList.push(oRecord.Material);
                }
            });

            return aMaterialList;
        };

        /**
         * Calculate month difference between two dates
         * Formula: (Current_Year - Record_Year) × 12 + (Current_Month - Record_Month)
         * @param {Date} oCurrentDate - Current/reference date
         * @param {Date} oRecordDate - Record date
         * @returns {number} Number of complete calendar months difference
         */
        this.calculateMonthDifference = function (oCurrentDate, oRecordDate) {
            if (!oCurrentDate || !oRecordDate) {
                return -1;
            }

            var iCurrentYear = oCurrentDate.getFullYear();
            var iCurrentMonth = oCurrentDate.getMonth();
            var iRecordYear = oRecordDate.getFullYear();
            var iRecordMonth = oRecordDate.getMonth();

            return (iCurrentYear - iRecordYear) * 12 + (iCurrentMonth - iRecordMonth);
        };

        /**
         * Assign record to appropriate month bucket
         * @param {Date} oRecordDate - Record date
         * @param {Date} oReferenceDate - Reference date (current date)
         * @returns {string} Bucket name or null if outside window
         */
        this.assignToBucket = function (oRecordDate, oReferenceDate) {
            var iMonthDiff = this.calculateMonthDifference(oReferenceDate, oRecordDate);

            if (iMonthDiff < 0 || iMonthDiff > 5) {
                return null; // Outside 6-month window
            }

            switch (iMonthDiff) {
                case 0: return "currentMonth";
                case 1: return "month1";
                case 2: return "month2";
                case 3: return "month3";
                case 4: return "month4";
                case 5: return "month5";
                default: return null;
            }
        };

        /**
         * Generate month keys for the last 6 months from a given date
         * @param {Date} oEndDate - End date for the period (typically current date)
         * @returns {Array} Array of month objects with key, displayName, and date
         */
        this.generateMonthKeys = function (oEndDate) {
            var aMonths = [];
            var oDate = new Date(oEndDate);

            for (var i = 0; i < 6; i++) {
                var sMonthKey = this._formatMonthKey(oDate);
                var sDisplayName = i === 0 ? "Current Month" : "Month-" + i;
                var sBucketKey = i === 0 ? "currentMonth" : "month" + i;

                aMonths.push({
                    key: sMonthKey,
                    bucketKey: sBucketKey,
                    displayName: sDisplayName,
                    date: new Date(oDate),
                    year: oDate.getFullYear(),
                    month: oDate.getMonth()
                });

                // Move to previous month
                oDate.setMonth(oDate.getMonth() - 1);
            }

            return aMonths;
        };

        /**
         * Format date to month key (YYYYMM)
         * @param {Date} oDate - Date to format
         * @returns {string} Month key in YYYYMM format
         */
        this._formatMonthKey = function (oDate) {
            var sYear = oDate.getFullYear().toString();
            var sMonth = (oDate.getMonth() + 1).toString().padStart(2, '0');
            return sYear + sMonth;
        };

        /**
         * Aggregate PIR data by material and month
         * @param {Array} aPIRData - PIR data from YY1_PIRUPLOADPLAN
         * @param {Array} aMonthKeys - Array of month keys to aggregate
         * @param {Array} aMaterialList - List of materials to include (from Step 1)
         * @param {Date} oReferenceDate - Reference date for bucketing
         * @returns {Object} Map of material -> bucket -> quantity
         */
        this.aggregatePIRByMonth = function (aPIRData, aMonthKeys, aMaterialList, oReferenceDate) {
            var oPIRMap = {};

            if (!aPIRData || aPIRData.length === 0) {
                return oPIRMap;
            }

            // Create material lookup for filtering
            var oMaterialLookup = {};
            if (aMaterialList) {
                aMaterialList.forEach(function (sMaterial) {
                    oMaterialLookup[sMaterial] = true;
                });
            }

            aPIRData.forEach(function (oRecord) {
                var sMaterial = oRecord.Material;

                // Filter by material list if provided
                if (aMaterialList && aMaterialList.length > 0 && !oMaterialLookup[sMaterial]) {
                    return;
                }

                // Parse PIRDATE (string in YYYYMMDD format)
                var sPIRDate = oRecord.PIRDATE;
                if (!sPIRDate || sPIRDate.length < 8) {
                    return;
                }

                // Convert YYYYMMDD string to Date object
                var oDate = new Date(
                    parseInt(sPIRDate.substring(0, 4), 10),
                    parseInt(sPIRDate.substring(4, 6), 10) - 1,
                    parseInt(sPIRDate.substring(6, 8), 10)
                );

                if (!sMaterial || !oDate) {
                    return;
                }

                // Assign to bucket
                var sBucket = this.assignToBucket(oDate, oReferenceDate);
                if (!sBucket) {
                    return; // Outside 6-month window
                }

                if (!oPIRMap[sMaterial]) {
                    oPIRMap[sMaterial] = {};
                }

                if (!oPIRMap[sMaterial][sBucket]) {
                    oPIRMap[sMaterial][sBucket] = 0;
                }

                // Parse PIRQUANTITY (convert string to number)
                var fQuantity = parseFloat(oRecord.PIRQUANTITY) || 0;
                oPIRMap[sMaterial][sBucket] += fQuantity;
            }.bind(this));

            return oPIRMap;
        };

        /**
         * Aggregate Sales data by material and month (Movement Type 601 only)
         * @param {Array} aSalesData - Sales data from YY1_SALESDATA
         * @param {Array} aMonthKeys - Array of month keys to aggregate
         * @param {Date} oReferenceDate - Reference date for bucketing
         * @returns {Object} Map of material -> bucket -> quantity
         */
        this.aggregateSalesByMonth = function (aSalesData, aMonthKeys, oReferenceDate) {
            var oSalesMap = {};

            if (!aSalesData || aSalesData.length === 0) {
                return oSalesMap;
            }

            aSalesData.forEach(function (oRecord) {
                var sMaterial = oRecord.Material;

                // Filter by Movement Type 601 (Sales)
                if (oRecord.GoodsMovementType !== "601") {
                    return;
                }

                var oDate = oRecord.PostingDate ? new Date(oRecord.PostingDate) :
                    (oRecord.CalendarDate ? new Date(oRecord.CalendarDate) : null);

                if (!sMaterial || !oDate) {
                    return;
                }

                // Assign to bucket
                var sBucket = this.assignToBucket(oDate, oReferenceDate);
                if (!sBucket) {
                    return; // Outside 6-month window
                }

                if (!oSalesMap[sMaterial]) {
                    oSalesMap[sMaterial] = {};
                }

                if (!oSalesMap[sMaterial][sBucket]) {
                    oSalesMap[sMaterial][sBucket] = 0;
                }

                var fQuantity = parseFloat(oRecord.Quantity || oRecord.SalesQuantity || 0);
                oSalesMap[sMaterial][sBucket] += fQuantity;
            }.bind(this));

            return oSalesMap;
        };

        /**
         * Aggregate Consumption data by material and month
         * Based on product type and goods movement type:
         * - FERT: Goods Movement Type K01
         * - HALB/ROH/VERP: Goods Movement Type 261
         * @param {Array} aConsumptionData - Consumption/Goods Movement data
         * @param {Array} aMaterialMaster - Material master data with types
         * @param {Array} aMonthKeys - Array of month keys to aggregate
         * @param {Date} oReferenceDate - Reference date for bucketing
         * @returns {Object} Map of material -> bucket -> quantity
         */
        this.aggregateConsumptionByMonth = function (aConsumptionData, aMaterialMaster, aMonthKeys, oReferenceDate) {
            var oConsumptionMap = {};

            if (!aConsumptionData || aConsumptionData.length === 0) {
                return oConsumptionMap;
            }

            // Create material type map for quick lookup
            var oMaterialTypeMap = {};
            if (aMaterialMaster) {
                aMaterialMaster.forEach(function (oMat) {
                    oMaterialTypeMap[oMat.Material] = oMat.MaterialType;
                });
            }

            aConsumptionData.forEach(function (oRecord) {
                var sMaterial = oRecord.Material;
                var oDate = oRecord.PostingDate ? new Date(oRecord.PostingDate) : null;
                var sMovementType = oRecord.GoodsMovementType || "";
                var sMaterialType = oMaterialTypeMap[sMaterial] || "";

                if (!sMaterial || !oDate) {
                    return;
                }

                // Filter based on material type and movement type
                var bInclude = false;
                if (sMaterialType === "FERT" && sMovementType === "K01") {
                    bInclude = true;
                } else if ((sMaterialType === "HALB" || sMaterialType === "ROH" || sMaterialType === "VERP") && sMovementType === "261") {
                    bInclude = true;
                }

                if (!bInclude) {
                    return;
                }

                // Assign to bucket
                var sBucket = this.assignToBucket(oDate, oReferenceDate);
                if (!sBucket) {
                    return; // Outside 6-month window
                }

                if (!oConsumptionMap[sMaterial]) {
                    oConsumptionMap[sMaterial] = {};
                }

                if (!oConsumptionMap[sMaterial][sBucket]) {
                    oConsumptionMap[sMaterial][sBucket] = 0;
                }

                var fQuantity = parseFloat(oRecord.Quantity || 0);
                oConsumptionMap[sMaterial][sBucket] += fQuantity;
            }.bind(this));

            return oConsumptionMap;
        };

        /**
         * Calculate average for a material across months
         * @param {Object} oMonthData - Object with bucket keys and quantities
         * @returns {number} Average quantity
         */
        this.calculateAverage = function (oMonthData) {
            if (!oMonthData) {
                return 0;
            }

            var fTotal = 0;
            var iCount = 0;

            // Sum all bucket values
            Object.keys(oMonthData).forEach(function (sBucket) {
                fTotal += oMonthData[sBucket] || 0;
                iCount++;
            });

            return iCount > 0 ? fTotal / iCount : 0;
        };

        /**
         * Calculate shortage quantity
         * Formula: (PIR Current Month) - (Sales Current Month) - (Available Stock)
         * @param {number} fPIRCurrentMonth - PIR quantity for current month
         * @param {number} fSalesCurrentMonth - Sales quantity for current month
         * @param {number} fAvailableStock - Available stock quantity
         * @returns {number} Shortage quantity (positive = shortage, negative = surplus)
         */
        this.calculateShortage = function (fPIRCurrentMonth, fSalesCurrentMonth, fAvailableStock) {
            var fShortage = fPIRCurrentMonth - fSalesCurrentMonth - fAvailableStock;
            return fShortage > 0 ? fShortage : 0;
        };

        /**
         * Calculate PIR vs Sales Variance
         * Formula: (Sales Current Month) - (PIR Current Month)
         * @param {number} fSalesCurrentMonth - Sales quantity for current month
         * @param {number} fPIRCurrentMonth - PIR quantity for current month
         * @returns {number} Variance (positive = demand exceeded forecast, negative = demand below forecast)
         */
        this.calculatePIRvsSalesVariance = function (fSalesCurrentMonth, fPIRCurrentMonth) {
            return fSalesCurrentMonth - fPIRCurrentMonth;
        };

        /**
         * Calculate Months of Supply (MOS)
         * Formula: Available Stock / Average Sales Qty
         * @param {number} fAvailableStock - Available stock quantity
         * @param {number} fAvgSales - Average sales quantity
         * @returns {number} Months of supply (or null if avg sales is 0)
         */
        this.calculateMonthsOfSupply = function (fAvailableStock, fAvgSales) {
            if (!fAvgSales || fAvgSales === 0) {
                return null; // Undefined
            }
            return fAvailableStock / fAvgSales;
        };

        /**
         * Determine status flag based on shortage and MOS
         * @param {number} fShortage - Shortage quantity
         * @param {number} fMOS - Months of supply
         * @returns {string} Status: "Critical", "Low", or "OK"
         */
        this.determineStatusFlag = function (fShortage, fMOS) {
            if (fShortage > 0) {
                return "Critical";
            }
            if (fMOS !== null && fMOS < 1) {
                return "Low";
            }
            return "OK";
        };

        /**
         * Generate complete report data with all calculations
         * @param {Object} oParams - Parameters object containing all data sources
         * @returns {Object} Object with reportData array and monthKeys array
         */
        this.generateReportData = function (oParams) {
            var aMaterials = oParams.materials || [];
            var aPIRData = oParams.pirData || [];
            var aSalesData = oParams.salesData || [];
            var aConsumptionData = oParams.consumptionData || [];
            var aStockData = oParams.stockData || [];
            var oEndDate = oParams.endDate || new Date();

            // Generate month keys
            var aMonthKeys = this.generateMonthKeys(oEndDate);

            // Step 1: Identify material master list from sales data
            var aMaterialList = this.identifyMaterialMasterList(aSalesData, {
                productType: oParams.productType || "FERT",
                materialFrom: oParams.materialFrom,
                materialTo: oParams.materialTo,
                dateFrom: oParams.startDate,
                dateTo: oEndDate
            });

            // Step 2 & 3: Aggregate data by month using identified materials
            var oPIRMap = this.aggregatePIRByMonth(aPIRData, aMonthKeys, aMaterialList, oEndDate);
            var oSalesMap = this.aggregateSalesByMonth(aSalesData, aMonthKeys, oEndDate);
            var oConsumptionMap = this.aggregateConsumptionByMonth(aConsumptionData, aMaterials, aMonthKeys, oEndDate);

            // Create stock map for quick lookup
            var oStockMap = {};
            aStockData.forEach(function (oStock) {
                oStockMap[oStock.Material] = parseFloat(oStock.AvailableStock || oStock.Stock || 0);
            });

            // Generate report rows
            var aReportData = [];

            // Use material list from Step 1 if available, otherwise use all materials
            var aMaterialsToProcess = aMaterialList.length > 0 ?
                aMaterials.filter(function (m) { return aMaterialList.indexOf(m.Material) !== -1; }) :
                aMaterials;

            aMaterialsToProcess.forEach(function (oMaterial) {
                var sMaterial = oMaterial.Material;
                var oRow = {
                    material: sMaterial,
                    materialDescription: oMaterial.MaterialDescription || "",
                    materialType: oMaterial.MaterialType || "",
                    pir: {},
                    sales: {},
                    consumption: {},
                    availableStock: oStockMap[sMaterial] || 0
                };

                // Add monthly data for each bucket
                aMonthKeys.forEach(function (oMonth) {
                    var sBucket = oMonth.bucketKey;
                    oRow.pir[sBucket] = (oPIRMap[sMaterial] && oPIRMap[sMaterial][sBucket]) || 0;
                    oRow.sales[sBucket] = (oSalesMap[sMaterial] && oSalesMap[sMaterial][sBucket]) || 0;
                    oRow.consumption[sBucket] = (oConsumptionMap[sMaterial] && oConsumptionMap[sMaterial][sBucket]) || 0;
                });

                // Calculate averages
                oRow.avgPIR = this.calculateAverage(oRow.pir);
                oRow.avgSales = this.calculateAverage(oRow.sales);
                oRow.avgConsumption = this.calculateAverage(oRow.consumption);

                // Calculate shortage
                var fPIRCurrent = oRow.pir.currentMonth || 0;
                var fSalesCurrent = oRow.sales.currentMonth || 0;
                oRow.shortageQty = this.calculateShortage(fPIRCurrent, fSalesCurrent, oRow.availableStock);

                // Calculate PIR vs Sales Variance
                oRow.pirVsSalesVariance = this.calculatePIRvsSalesVariance(fSalesCurrent, fPIRCurrent);

                // Calculate Months of Supply
                oRow.monthsOfSupply = this.calculateMonthsOfSupply(oRow.availableStock, oRow.avgSales);

                // Determine status flag
                oRow.statusFlag = this.determineStatusFlag(oRow.shortageQty, oRow.monthsOfSupply);

                aReportData.push(oRow);
            }.bind(this));

            return {
                reportData: aReportData,
                monthKeys: aMonthKeys
            };
        };

        /**
         * Legacy KPI calculation method (kept for backward compatibility)
         */
        this.calculateKPIs = function (aData) {
            if (!aData || aData.length === 0) {
                return {
                    totalSalesQty: 0,
                    avgDemand: 0,
                    stockCoverage: 0,
                    materialCount: 0
                };
            }

            var totalSalesQty = 0;
            var totalDemand = 0;
            var totalStock = 0;
            var materialSet = {};
            var recordCount = 0;

            aData.forEach(function (oRecord) {
                if (oRecord.SalesQuantity) {
                    totalSalesQty += parseFloat(oRecord.SalesQuantity) || 0;
                }
                if (oRecord.Demand) {
                    totalDemand += parseFloat(oRecord.Demand) || 0;
                }
                if (oRecord.Stock) {
                    totalStock += parseFloat(oRecord.Stock) || 0;
                }
                if (oRecord.Material) {
                    materialSet[oRecord.Material] = true;
                }
                recordCount++;
            });

            var avgDemand = recordCount > 0 ? totalDemand / recordCount : 0;
            var stockCoverage = totalDemand > 0 ? (totalStock / totalDemand) * 100 : 0;

            return {
                totalSalesQty: Math.round(totalSalesQty),
                avgDemand: Math.round(avgDemand * 100) / 100,
                stockCoverage: Math.round(stockCoverage * 100) / 100,
                materialCount: Object.keys(materialSet).length
            };
        };

        /**
         * Legacy aggregation methods (kept for backward compatibility)
         */
        this.aggregateByDate = function (aData) {
            if (!aData || aData.length === 0) {
                return [];
            }

            var oDateMap = {};

            aData.forEach(function (oRecord) {
                var sDate = oRecord.Date || oRecord.CalendarDate || "Unknown";

                if (!oDateMap[sDate]) {
                    oDateMap[sDate] = {
                        date: sDate,
                        salesQty: 0,
                        demand: 0,
                        stock: 0,
                        count: 0
                    };
                }

                oDateMap[sDate].salesQty += parseFloat(oRecord.SalesQuantity) || 0;
                oDateMap[sDate].demand += parseFloat(oRecord.Demand) || 0;
                oDateMap[sDate].stock += parseFloat(oRecord.Stock) || 0;
                oDateMap[sDate].count++;
            });

            var aChartData = Object.keys(oDateMap).map(function (sDate) {
                return oDateMap[sDate];
            }).sort(function (a, b) {
                return new Date(a.date) - new Date(b.date);
            });

            return aChartData;
        };
    };
});
