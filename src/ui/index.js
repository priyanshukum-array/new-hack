import addOnUISdk from "https://new.express.adobe.com/static/add-on-sdk/sdk.js";

addOnUISdk.ready.then(async () => {
    console.log("addOnUISdk is ready for use.");

    // Get the UI runtime.
    const { runtime } = addOnUISdk.instance;

    // Get the proxy object, which is required
    // to call the APIs defined in the Document Sandbox runtime
    // i.e., in the `code.js` file of this add-on.
    const sandboxProxy = await runtime.apiProxy("documentSandbox");

    const imageUpload = document.getElementById("imageUpload");
    const colorBar = document.getElementById("colorBar");
    const importButton = document.getElementById("importButton");
    const grayscaleToggle = document.getElementById("grayscaleToggle");
    const glitchToggle = document.getElementById("glitchToggle");
    const horrorEffectsToggle = document.getElementById("horrorEffectsToggle");
    const analyzeSignalButton = document.getElementById("analyzeSignalButton");
    const previewContainer = document.getElementById("previewContainer");
    const previewImage = document.getElementById("previewImage");
    const previewLoading = document.getElementById("previewLoading");
    const signalAnalysisContainer = document.getElementById("signalAnalysisContainer");
    const signalPlotCanvas = document.getElementById("signalPlotCanvas");
    const signalResults = document.getElementById("signalResults");
    
    // Track grayscale state
    let grayscaleEnabled = false;
    // Track glitch effect state
    let glitchEnabled = false;
    // Track advanced horror effects state
    let horrorEffectsEnabled = false;
    // Store current image for preview
    let currentImageFile = null;
    let currentImageElement = null;
    let currentPreviewUrl = null; // Track preview URL to revoke old ones
    
    if (!imageUpload) {
        console.error("Image upload element not found!");
        return;
    }
    if (!colorBar) {
        console.error("Color bar element not found!");
        return;
    }
    if (!importButton) {
        console.error("Import button element not found!");
        return;
    }
    if (!grayscaleToggle) {
        console.error("Grayscale toggle element not found!");
        return;
    }
    if (!glitchToggle) {
        console.error("Glitch toggle element not found!");
        return;
    }
    if (!horrorEffectsToggle) {
        console.error("Horror effects toggle element not found!");
        return;
    }
    if (!previewContainer) {
        console.error("Preview container element not found!");
        return;
    }
    if (!previewImage) {
        console.error("Preview image element not found!");
        return;
    }
    if (!analyzeSignalButton) {
        console.error("Analyze signal button element not found!");
        return;
    }
    if (!signalAnalysisContainer) {
        console.error("Signal analysis container element not found!");
        return;
    }
    if (!signalPlotCanvas) {
        console.error("Signal plot canvas element not found!");
        return;
    }
    if (!signalResults) {
        console.error("Signal results element not found!");
        return;
    }
    
    console.log("Elements found, setting up event listener...");

    // Helper function to calculate color distance
    function colorDistance(rgb1, rgb2) {
        const [r1, g1, b1] = rgb1;
        const [r2, g2, b2] = rgb2;
        return Math.sqrt(
            Math.pow(r2 - r1, 2) + Math.pow(g2 - g1, 2) + Math.pow(b2 - b1, 2)
        );
    }

    // Helper function to find closest dominant color for a pixel
    function findClosestColor(pixelRgb, dominantColors) {
        let minDistance = Infinity;
        let closestIndex = 0;
        
        dominantColors.forEach((color, index) => {
            const distance = colorDistance(pixelRgb, color);
            if (distance < minDistance) {
                minDistance = distance;
                closestIndex = index;
            }
        });
        
        return closestIndex;
    }

    // Function to calculate color percentages from pixel data
    async function calculateColorPercentages(image, dominantColors) {
        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            ctx.drawImage(image, 0, 0);
            
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const pixels = imageData.data;
            const colorCounts = new Array(dominantColors.length).fill(0);
            const totalPixels = canvas.width * canvas.height;
            
            // Sample pixels (every 10th pixel for performance)
            const sampleRate = 10;
            let sampledPixels = 0;
            
            for (let i = 0; i < pixels.length; i += 4 * sampleRate) {
                const r = pixels[i];
                const g = pixels[i + 1];
                const b = pixels[i + 2];
                const pixelRgb = [r, g, b];
                
                const closestIndex = findClosestColor(pixelRgb, dominantColors);
                colorCounts[closestIndex]++;
                sampledPixels++;
            }
            
            // Calculate percentages
            const percentages = colorCounts.map(count => 
                (count / sampledPixels) * 100
            );
            
            resolve(percentages);
        });
    }

    // Function to convert RGB to hex
    function rgbToHex(r, g, b) {
        return "#" + [r, g, b].map(x => {
            const hex = x.toString(16);
            return hex.length === 1 ? "0" + hex : hex;
        }).join("");
    }

    // Function to determine if color is light or dark (for text contrast)
    function isLightColor(r, g, b) {
        const brightness = (r * 299 + g * 587 + b * 114) / 1000;
        return brightness > 128;
    }

    // ==================== SIGNAL ANALYSIS FUNCTIONS ====================
    
    // Helper: Convert image to 1D grayscale signal (raster scan order)
    function imageToSignal(image) {
        const canvas = document.createElement("canvas");
        const ctx = canvas.getContext("2d");
        
        canvas.width = image.naturalWidth;
        canvas.height = image.naturalHeight;
        ctx.drawImage(image, 0, 0);
        
        const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
        const data = imageData.data;
        const signal = [];
        
        // Convert RGB to grayscale and flatten in raster scan order (row-by-row)
        for (let i = 0; i < data.length; i += 4) {
            const r = data[i];
            const g = data[i + 1];
            const b = data[i + 2];
            
            // Grayscale intensity: I = 0.299R + 0.587G + 0.114B
            const intensity = 0.299 * r + 0.587 * g + 0.114 * b;
            signal.push(intensity);
        }
        
        return signal;
    }
    
    // Helper: Simple FFT implementation (iterative Cooley-Tukey algorithm)
    function fft(signal) {
        let N = signal.length;
        
        // Ensure N is a power of 2 (pad with zeros if needed)
        let paddedLength = 1;
        while (paddedLength < N) {
            paddedLength *= 2;
        }
        
        // Pad signal with zeros
        const paddedSignal = new Array(paddedLength);
        for (let i = 0; i < paddedLength; i++) {
            paddedSignal[i] = i < N ? signal[i] : 0;
        }
        
        N = paddedLength;
        
        // Bit-reverse permutation
        const result = new Array(N);
        const logN = Math.log2(N);
        for (let i = 0; i < N; i++) {
            let j = 0;
            let temp = i;
            for (let k = 0; k < logN; k++) {
                j = (j << 1) | (temp & 1);
                temp >>= 1;
            }
            result[j] = { real: paddedSignal[i], imag: 0 };
        }
        
        // Iterative FFT
        for (let size = 2; size <= N; size *= 2) {
            const halfSize = size / 2;
            const wStep = -2 * Math.PI / size;
            
            for (let k = 0; k < N; k += size) {
                for (let j = 0; j < halfSize; j++) {
                    const u = result[k + j];
                    const v = {
                        real: Math.cos(wStep * j) * result[k + j + halfSize].real - Math.sin(wStep * j) * result[k + j + halfSize].imag,
                        imag: Math.sin(wStep * j) * result[k + j + halfSize].real + Math.cos(wStep * j) * result[k + j + halfSize].imag
                    };
                    
                    result[k + j] = {
                        real: u.real + v.real,
                        imag: u.imag + v.imag
                    };
                    result[k + j + halfSize] = {
                        real: u.real - v.real,
                        imag: u.imag - v.imag
                    };
                }
            }
        }
        
        return result;
    }
    
    // Helper: Calculate magnitude spectrum from FFT
    function getMagnitudeSpectrum(fftResult) {
        return fftResult.map(complex => 
            Math.sqrt(complex.real * complex.real + complex.imag * complex.imag)
        );
    }
    
    // Helper: Find highest significant frequency component
    function findMaxFrequency(magnitudeSpectrum, samplingRate) {
        // Skip DC component (index 0) and find max in remaining spectrum
        let maxMagnitude = 0;
        let maxIndex = 0;
        
        // Only consider first half (Nyquist limit)
        const nyquistLimit = Math.floor(magnitudeSpectrum.length / 2);
        
        for (let i = 1; i < nyquistLimit; i++) {
            if (magnitudeSpectrum[i] > maxMagnitude) {
                maxMagnitude = magnitudeSpectrum[i];
                maxIndex = i;
            }
        }
        
        // Convert bin index to frequency
        // Frequency = (bin_index / N) * sampling_rate
        const frequency = (maxIndex / magnitudeSpectrum.length) * samplingRate;
        
        return {
            frequency: frequency,
            magnitude: maxMagnitude,
            binIndex: maxIndex
        };
    }
    
    // Helper: Plot signal on canvas
    function plotSignal(canvas, signal, title = "Digital Signal") {
        // Set explicit canvas dimensions if not set
        if (!canvas.width || !canvas.height) {
            canvas.width = canvas.offsetWidth || 800;
            canvas.height = canvas.offsetHeight || 300;
        }
        
        const ctx = canvas.getContext("2d");
        const width = canvas.width;
        const height = canvas.height;
        const padding = 40;
        const plotWidth = width - 2 * padding;
        const plotHeight = height - 2 * padding;
        
        // Clear canvas
        ctx.clearRect(0, 0, width, height);
        ctx.fillStyle = "#ffffff";
        ctx.fillRect(0, 0, width, height);
        
        // Draw axes
        ctx.strokeStyle = "#333";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.moveTo(padding, padding);
        ctx.lineTo(padding, height - padding);
        ctx.lineTo(width - padding, height - padding);
        ctx.stroke();
        
        // Draw labels
        ctx.fillStyle = "#333";
        ctx.font = "12px Arial";
        ctx.textAlign = "center";
        ctx.fillText("Sample Index (pixel)", width / 2, height - 10);
        ctx.save();
        ctx.translate(15, height / 2);
        ctx.rotate(-Math.PI / 2);
        ctx.fillText("Intensity (0-255)", 0, 0);
        ctx.restore();
        
        // Draw title
        ctx.textAlign = "left";
        ctx.font = "14px Arial";
        ctx.fillText(title, padding, 20);
        
        // Draw signal
        if (signal.length > 0) {
            const maxValue = 255;
            const minValue = 0;
            const xScale = plotWidth / (signal.length - 1);
            const yScale = plotHeight / (maxValue - minValue);
            
            ctx.strokeStyle = "#0066cc";
            ctx.lineWidth = 1;
            ctx.beginPath();
            
            // Downsample for performance if signal is very long
            const step = signal.length > plotWidth ? Math.ceil(signal.length / plotWidth) : 1;
            
            for (let i = 0; i < signal.length; i += step) {
                const x = padding + i * xScale;
                const y = height - padding - (signal[i] - minValue) * yScale;
                
                if (i === 0) {
                    ctx.moveTo(x, y);
                } else {
                    ctx.lineTo(x, y);
                }
            }
            ctx.stroke();
        }
    }
    
    // Main function: Analyze signal and compute carrier frequency
    async function analyzeSignal() {
        if (!currentImageElement) {
            alert("Please upload an image first.");
            return;
        }
        
        analyzeSignalButton.disabled = true;
        analyzeSignalButton.textContent = "Analyzing...";
        signalAnalysisContainer.classList.add("show");
        signalResults.textContent = "Processing...";
        
        try {
            console.log("Starting signal analysis...");
            
            // Step 1: Convert image to 1D signal
            console.log("Converting image to signal...");
            const signal = imageToSignal(currentImageElement);
            console.log(`Signal length: ${signal.length} samples`);
            
            if (signal.length === 0) {
                throw new Error("Failed to extract signal from image");
            }
            
            // Step 2: Plot the signal
            console.log("Plotting signal...");
            plotSignal(signalPlotCanvas, signal, "Digital Signal (Raster Scan)");
            
            // Step 3: Compute FFT
            console.log("Computing FFT...");
            // For very large signals, we might need to downsample
            let signalToAnalyze = signal;
            const maxFFTSize = 16384; // Limit FFT size for performance
            
            if (signal.length > maxFFTSize) {
                console.log(`Signal too large (${signal.length}), downsampling to ${maxFFTSize}...`);
                const downsampleFactor = Math.ceil(signal.length / maxFFTSize);
                signalToAnalyze = [];
                for (let i = 0; i < signal.length; i += downsampleFactor) {
                    signalToAnalyze.push(signal[i]);
                }
                console.log(`Downsampled to ${signalToAnalyze.length} samples`);
            }
            
            const fftResult = fft(signalToAnalyze);
            const magnitudeSpectrum = getMagnitudeSpectrum(fftResult);
            console.log(`FFT computed, spectrum length: ${magnitudeSpectrum.length}`);
            
            // Step 4: Determine sampling frequency
            // For images, we can use normalized frequency or assume a pixel rate
            // Using normalized frequency: Fs = 1 (normalized)
            // For actual frequency, we'd need to know pixel dimensions and time
            // For academic purposes, we'll use normalized frequency
            const samplingRate = 1.0; // Normalized (1 sample per pixel)
            
            // Step 5: Find maximum frequency component
            const maxFreqResult = findMaxFrequency(magnitudeSpectrum, samplingRate);
            const Fmax = maxFreqResult.frequency;
            
            // Step 6: Calculate recommended carrier frequency
            // Fc = 10 × Fmax
            const Fc = 10 * Fmax;
            
            // Step 7: Display results
            signalResults.innerHTML = `
                <strong>Signal Analysis Results:</strong><br>
                Signal Length: ${signal.length.toLocaleString()} samples<br>
                Sampling Rate (normalized): ${samplingRate.toFixed(4)}<br>
                <br>
                <strong>Frequency Analysis:</strong><br>
                Maximum Frequency Component (Fmax): ${Fmax.toFixed(6)} (normalized)<br>
                Fmax Magnitude: ${maxFreqResult.magnitude.toFixed(2)}<br>
                <br>
                <strong>Carrier Frequency Recommendation:</strong><br>
                Recommended Carrier Frequency (Fc = 10 × Fmax): ${Fc.toFixed(6)} (normalized)<br>
                <br>
                <em>Note: Frequencies are normalized. For actual frequencies, multiply by pixel rate (pixels/second).</em>
            `;
            
            console.log("Signal analysis complete:");
            console.log(`Fmax: ${Fmax.toFixed(6)}`);
            console.log(`Recommended Fc: ${Fc.toFixed(6)}`);
            
        } catch (error) {
            console.error("Error analyzing signal:", error);
            signalResults.textContent = `Error: ${error.message}`;
        } finally {
            analyzeSignalButton.disabled = false;
            analyzeSignalButton.textContent = "Analyze Signal";
        }
    }
    
    // ==================== END SIGNAL ANALYSIS FUNCTIONS ====================

    // Function to update preview with current effects
    async function updatePreview() {
        if (!currentImageElement || !currentImageFile) {
            previewContainer.classList.remove("show");
            return;
        }

        previewContainer.classList.add("show");
        previewLoading.style.display = "block";
        previewImage.style.display = "none";

        try {
            // Revoke old preview URL if it exists
            if (currentPreviewUrl && currentPreviewUrl.startsWith("blob:")) {
                URL.revokeObjectURL(currentPreviewUrl);
            }
            
            // Apply advanced horror effects if enabled (includes grayscale, so skip separate grayscale)
            if (horrorEffectsEnabled) {
                const horrorBlob = await applyAdvancedHorrorEffects(currentImageElement);
                currentPreviewUrl = URL.createObjectURL(horrorBlob);
                previewImage.src = currentPreviewUrl;
            } else {
                let processedImg = currentImageElement;
                
                // Apply grayscale if enabled
                if (grayscaleEnabled) {
                    const grayscaleBlob = await convertToGrayscale(processedImg);
                    const grayscaleImg = new Image();
                    const grayscaleUrl = URL.createObjectURL(grayscaleBlob);
                    processedImg = await new Promise((resolveImg, rejectImg) => {
                        grayscaleImg.onload = () => {
                            URL.revokeObjectURL(grayscaleUrl);
                            resolveImg(grayscaleImg);
                        };
                        grayscaleImg.onerror = () => {
                            URL.revokeObjectURL(grayscaleUrl);
                            rejectImg(new Error("Failed to load grayscale image"));
                        };
                        grayscaleImg.src = grayscaleUrl;
                    });
                }
                
                // Apply glitch effect if enabled
                if (glitchEnabled) {
                    const glitchBlob = await applyHorrorGlitchEffect(processedImg);
                    currentPreviewUrl = URL.createObjectURL(glitchBlob);
                    previewImage.src = currentPreviewUrl;
                } else {
                    // Convert processed image to data URL for preview
                    const tempCanvas = document.createElement("canvas");
                    const tempCtx = tempCanvas.getContext("2d");
                    tempCanvas.width = processedImg.naturalWidth;
                    tempCanvas.height = processedImg.naturalHeight;
                    tempCtx.drawImage(processedImg, 0, 0);
                    currentPreviewUrl = tempCanvas.toDataURL("image/png");
                    previewImage.src = currentPreviewUrl;
                }
            }
            
            previewImage.onload = () => {
                previewLoading.style.display = "none";
                previewImage.style.display = "block";
            };
        } catch (error) {
            console.error("Error updating preview:", error);
            previewLoading.textContent = "Error generating preview";
            previewLoading.style.display = "block";
            previewImage.style.display = "none";
        }
    }

    // Function to convert image to grayscale using the formula: gray = 0.299×R + 0.587×G + 0.114×B
    function convertToGrayscale(image) {
        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
    
            // Use full resolution for the actual import
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
    
            ctx.drawImage(image, 0, 0);
    
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
    
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
    
                // Grayscale formula: gray = 0.299×R + 0.587×G + 0.114×B
                const gray = 0.299 * r + 0.587 * g + 0.114 * b;
    
                data[i] = gray;     // R
                data[i + 1] = gray; // G
                data[i + 2] = gray; // B
            }
    
            ctx.putImageData(imageData, 0, 0);
    
            canvas.toBlob((blob) => {
                resolve(blob);
            }, "image/png");
        });
    }

    // Function to apply horror glitch effect to image
    function applyHorrorGlitchEffect(image) {
        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
    
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
    
            // Draw original image
            ctx.drawImage(image, 0, 0);
    
            const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            const data = imageData.data;
            const originalData = new Uint8ClampedArray(data);
    
            // Apply contrast and grayscale filter (80% grayscale, 150% contrast)
            for (let i = 0; i < data.length; i += 4) {
                const r = originalData[i];
                const g = originalData[i + 1];
                const b = originalData[i + 2];
    
                // Convert to grayscale
                const gray = 0.299 * r + 0.587 * g + 0.114 * b;
                
                // Apply 80% grayscale (mix 80% gray with 20% original)
                const grayMix = gray * 0.8 + (r * 0.067 + g * 0.067 + b * 0.066);
                
                // Apply contrast (150%)
                const contrast = 1.5;
                const contrastGray = ((grayMix / 255 - 0.5) * contrast + 0.5) * 255;
                const clampedGray = Math.max(0, Math.min(255, contrastGray));
    
                data[i] = clampedGray;     // R
                data[i + 1] = clampedGray; // G
                data[i + 2] = clampedGray; // B
            }
    
            ctx.putImageData(imageData, 0, 0);
    
            // Create final canvas for glitch effect with cyan/red split
            const glitchCanvas = document.createElement("canvas");
            const glitchCtx = glitchCanvas.getContext("2d");
            glitchCanvas.width = canvas.width;
            glitchCanvas.height = canvas.height;
    
            // Draw base processed image
            glitchCtx.drawImage(canvas, 0, 0);
    
            // Create cyan layer (offset left by 3px)
            const cyanCanvas = document.createElement("canvas");
            const cyanCtx = cyanCanvas.getContext("2d");
            cyanCanvas.width = canvas.width;
            cyanCanvas.height = canvas.height;
            cyanCtx.drawImage(canvas, 0, 0);
            
            const cyanData = cyanCtx.getImageData(0, 0, cyanCanvas.width, cyanCanvas.height);
            const cyanPixels = cyanData.data;
            for (let i = 0; i < cyanPixels.length; i += 4) {
                // Enhance cyan (reduce red, enhance green/blue)
                cyanPixels[i] = Math.max(0, cyanPixels[i] - 40);     // Reduce R
                cyanPixels[i + 1] = Math.min(255, cyanPixels[i + 1] + 20); // Enhance G
                cyanPixels[i + 2] = Math.min(255, cyanPixels[i + 2] + 40); // Enhance B (cyan)
            }
            cyanCtx.putImageData(cyanData, 0, 0);
            
            // Draw cyan layer offset to the left
            glitchCtx.globalAlpha = 0.5;
            glitchCtx.drawImage(cyanCanvas, -3, 0);
            glitchCtx.globalAlpha = 1.0;
    
            // Create red layer (offset right by 3px)
            const redCanvas = document.createElement("canvas");
            const redCtx = redCanvas.getContext("2d");
            redCanvas.width = canvas.width;
            redCanvas.height = canvas.height;
            redCtx.drawImage(canvas, 0, 0);
            
            const redData = redCtx.getImageData(0, 0, redCanvas.width, redCanvas.height);
            const redPixels = redData.data;
            for (let i = 0; i < redPixels.length; i += 4) {
                // Enhance red (reduce green/blue)
                redPixels[i] = Math.min(255, redPixels[i] + 40);     // Enhance R
                redPixels[i + 1] = Math.max(0, redPixels[i + 1] - 20); // Reduce G
                redPixels[i + 2] = Math.max(0, redPixels[i + 2] - 40); // Reduce B
            }
            redCtx.putImageData(redData, 0, 0);
            
            // Draw red layer offset to the right
            glitchCtx.globalAlpha = 0.5;
            glitchCtx.drawImage(redCanvas, 3, 0);
            glitchCtx.globalAlpha = 1.0;
    
            // Draw base image on top to blend everything
            glitchCtx.globalCompositeOperation = 'multiply';
            glitchCtx.globalAlpha = 0.7;
            glitchCtx.drawImage(canvas, 0, 0);
            glitchCtx.globalCompositeOperation = 'source-over';
            glitchCtx.globalAlpha = 1.0;
    
            glitchCanvas.toBlob((blob) => {
                resolve(blob);
            }, "image/png");
        });
    }

    // Function to apply refined analog horror effects (subtle and unsettling)
    function applyAdvancedHorrorEffects(image) {
        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            
            canvas.width = image.naturalWidth;
            canvas.height = image.naturalHeight;
            
            // Draw original image
            ctx.drawImage(image, 0, 0);
            
            const centerX = canvas.width / 2;
            const centerY = canvas.height / 2;
            
            let imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            let data = imageData.data;
            
            // STEP 1: Grayscale - Convert using luminance formula
            for (let i = 0; i < data.length; i += 4) {
                const r = data[i];
                const g = data[i + 1];
                const b = data[i + 2];
                
                // Grayscale formula: gray = 0.299*R + 0.587*G + 0.114*B
                const gray = 0.299 * r + 0.587 * g + 0.114 * b;
                
                data[i] = gray;     // R
                data[i + 1] = gray; // G
                data[i + 2] = gray; // B
            }
            ctx.putImageData(imageData, 0, 0);
            
            // STEP 2: Resolution Destruction (Pixelation) - Preserve more detail
            // Downscale to ~1/4 instead of 1/6 to preserve facial structure
            const pixelatedWidth = Math.max(1, Math.floor(canvas.width / 4));
            const pixelatedHeight = Math.max(1, Math.floor(canvas.height / 4));
            
            const pixelatedCanvas = document.createElement("canvas");
            const pixelatedCtx = pixelatedCanvas.getContext("2d");
            pixelatedCanvas.width = pixelatedWidth;
            pixelatedCanvas.height = pixelatedHeight;
            
            // Disable smoothing for pixelation
            pixelatedCtx.imageSmoothingEnabled = false;
            pixelatedCtx.drawImage(canvas, 0, 0, pixelatedWidth, pixelatedHeight);
            
            // Upscale back to original size with smoothing disabled
            ctx.imageSmoothingEnabled = false;
            ctx.clearRect(0, 0, canvas.width, canvas.height);
            ctx.drawImage(pixelatedCanvas, 0, 0, canvas.width, canvas.height);
            ctx.imageSmoothingEnabled = true;
            
            // Get pixelated image data
            imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            data = imageData.data;
            
            // STEP 3: Reduced Noise / Static (20-30% less intense)
            // Original was ±35, now ±24-28 (reduced by ~25%)
            for (let i = 0; i < data.length; i += 4) {
                // Reduced noise: ±24-28 instead of ±35
                const noise = (Math.random() - 0.5) * 52; // Range: -26 to +26 (reduced by ~26%)
                const currentGray = data[i];
                const newGray = Math.max(0, Math.min(255, currentGray + noise));
                
                data[i] = newGray;     // R
                data[i + 1] = newGray; // G
                data[i + 2] = newGray; // B
            }
            ctx.putImageData(imageData, 0, 0);
            
            // STEP 4: Controlled Contrast Crush (preserve mid-tones)
            imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            data = imageData.data;
            
            for (let i = 0; i < data.length; i += 4) {
                const gray = data[i];
                let crushed;
                
                // More controlled contrast - preserve some mid-tones
                if (gray < 60) {
                    // Very dark pixels - darken moderately
                    crushed = gray * 0.5;
                } else if (gray > 195) {
                    // Very light pixels - brighten moderately
                    crushed = 255 - (255 - gray) * 0.5;
                } else if (gray < 100) {
                    // Dark mid-tones - slight darkening, preserve structure
                    crushed = gray * 0.75;
                } else if (gray > 155) {
                    // Light mid-tones - slight brightening, preserve structure
                    crushed = 255 - (255 - gray) * 0.75;
                } else {
                    // Central mid-tones - preserve for facial structure
                    crushed = gray * 0.9; // Slight darkening but keep detail
                }
                
                crushed = Math.max(0, Math.min(255, crushed));
                data[i] = crushed;     // R
                data[i + 1] = crushed; // G
                data[i + 2] = crushed; // B
            }
            ctx.putImageData(imageData, 0, 0);
            
            // STEP 5: Darken Eye Region More Than Rest of Face
            imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            data = imageData.data;
            
            // Eye region is typically in upper-middle area of face
            // Face is roughly in center 40% of image, eyes are in upper 60% of that region
            const faceWidth = canvas.width * 0.4;
            const faceHeight = canvas.height * 0.4;
            const faceX = centerX - faceWidth / 2;
            const faceY = centerY - faceHeight / 2;
            
            // Eye region: horizontal center, vertical at ~35% from top of face region
            const eyeY = faceY + faceHeight * 0.35;
            const eyeRegionHeight = faceHeight * 0.15; // Small vertical band for eyes
            const eyeRegionWidth = faceWidth * 0.6; // Horizontal band covering eyes
            
            for (let y = Math.max(0, Math.floor(eyeY)); y < Math.min(canvas.height, Math.floor(eyeY + eyeRegionHeight)); y++) {
                for (let x = Math.max(0, Math.floor(centerX - eyeRegionWidth / 2)); x < Math.min(canvas.width, Math.floor(centerX + eyeRegionWidth / 2)); x++) {
                    const index = (y * canvas.width + x) * 4;
                    if (index < data.length) {
                        // Darken eye region by 25-30% more than rest
                        const currentGray = data[index];
                        const darkened = currentGray * 0.7; // 30% darker
                        data[index] = Math.max(0, darkened);     // R
                        data[index + 1] = Math.max(0, darkened); // G
                        data[index + 2] = Math.max(0, darkened); // B
                    }
                }
            }
            ctx.putImageData(imageData, 0, 0);
            
            // STEP 6: Uneven Blur (Face Distortion) - Subtle
            // Light global blur
            const blurredCanvas = document.createElement("canvas");
            const blurredCtx = blurredCanvas.getContext("2d");
            blurredCanvas.width = canvas.width;
            blurredCanvas.height = canvas.height;
            blurredCtx.filter = "blur(0.8px)"; // Slightly less blur
            blurredCtx.drawImage(canvas, 0, 0);
            blurredCtx.filter = "none";
            
            // Draw blurred version back
            ctx.drawImage(blurredCanvas, 0, 0);
            
            // Moderate blur to central face region (not too heavy)
            const faceCanvas = document.createElement("canvas");
            const faceCtx = faceCanvas.getContext("2d");
            faceCanvas.width = faceWidth;
            faceCanvas.height = faceHeight;
            
            // Extract face region from blurred canvas
            faceCtx.drawImage(blurredCanvas, faceX, faceY, faceWidth, faceHeight, 0, 0, faceWidth, faceHeight);
            
            // Apply moderate blur to face region (reduced from 4px to 2.5px)
            const faceBlurredCanvas = document.createElement("canvas");
            const faceBlurredCtx = faceBlurredCanvas.getContext("2d");
            faceBlurredCanvas.width = faceWidth;
            faceBlurredCanvas.height = faceHeight;
            faceBlurredCtx.filter = "blur(2.5px)"; // Reduced blur to preserve more detail
            faceBlurredCtx.drawImage(faceCanvas, 0, 0);
            faceBlurredCtx.filter = "none";
            
            // Draw blurred face back onto main canvas with slight transparency to blend
            ctx.globalAlpha = 0.85; // Slight transparency to preserve some original detail
            ctx.drawImage(faceBlurredCanvas, faceX, faceY);
            ctx.globalAlpha = 1.0;
            
            // STEP 7: Uneven Scanlines (Analog Signal Damage)
            imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            data = imageData.data;
            
            // Randomized scanlines with varying opacity and spacing
            let scanlineY = 0;
            while (scanlineY < canvas.height) {
                // Random spacing between 2-4 pixels
                const spacing = 2 + Math.floor(Math.random() * 3);
                
                // Random opacity between 0.3-0.6 for unstable broadcast feel
                const opacity = 0.3 + Math.random() * 0.3;
                
                // Sometimes skip lines entirely (signal dropouts)
                if (Math.random() > 0.2) {
                    for (let x = 0; x < canvas.width; x++) {
                        const index = (scanlineY * canvas.width + x) * 4;
                        if (index < data.length) {
                            // Darken scanline with randomized opacity
                            const darkenFactor = 1 - (opacity * 0.4); // 0.4-0.7 range
                            data[index] = data[index] * darkenFactor;     // R
                            data[index + 1] = data[index + 1] * darkenFactor; // G
                            data[index + 2] = data[index + 2] * darkenFactor; // B
                        }
                    }
                }
                
                scanlineY += spacing;
            }
            ctx.putImageData(imageData, 0, 0);
            
            // STEP 8: Subtle Vignette (10-15% more darkening)
            // Create radial gradient to darken edges more subtly
            const gradient = ctx.createRadialGradient(
                centerX, centerY, 0,
                centerX, centerY, Math.max(canvas.width, canvas.height) * 0.75
            );
            gradient.addColorStop(0, "rgba(0, 0, 0, 0)");
            gradient.addColorStop(0.6, "rgba(0, 0, 0, 0)");
            gradient.addColorStop(0.85, "rgba(0, 0, 0, 0.3)");
            gradient.addColorStop(1, "rgba(0, 0, 0, 0.5)"); // Increased from 0.6 to 0.5 but more gradual
            
            ctx.fillStyle = gradient;
            ctx.fillRect(0, 0, canvas.width, canvas.height);
            
            // STEP 9: Optional JPEG Damage (subtle)
            imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
            data = imageData.data;
            
            // Create 8x8 block pattern (JPEG-like) - less frequent
            const blockSize = 8;
            for (let by = 0; by < canvas.height; by += blockSize) {
                for (let bx = 0; bx < canvas.width; bx += blockSize) {
                    // Less frequent artifacts (reduced from 15% to 8%)
                    if (Math.random() > 0.92) {
                        for (let y = by; y < Math.min(by + blockSize, canvas.height); y++) {
                            for (let x = bx; x < Math.min(bx + blockSize, canvas.width); x++) {
                                const index = (y * canvas.width + x) * 4;
                                if (index < data.length) {
                                    // Subtle quantization (less aggressive)
                                    data[index] = Math.floor(data[index] / 40) * 40;     // R
                                    data[index + 1] = Math.floor(data[index + 1] / 40) * 40; // G
                                    data[index + 2] = Math.floor(data[index + 2] / 40) * 40; // B
                                }
                            }
                        }
                    }
                }
            }
            ctx.putImageData(imageData, 0, 0);
            
            canvas.toBlob((blob) => {
                resolve(blob);
            }, "image/png");
        });
    }

    // Simple color quantization using median cut algorithm
    function quantizeColors(pixels, colorCount) {
        // Create color buckets
        const buckets = [pixels];
        const finalColors = [];

        // Split buckets until we have enough colors
        while (buckets.length < colorCount && buckets.length > 0) {
            const bucket = buckets.shift();
            if (bucket.length === 0) continue;

            // Find the color channel with the greatest range
            let rMin = 255, rMax = 0;
            let gMin = 255, gMax = 0;
            let bMin = 255, bMax = 0;

            bucket.forEach(pixel => {
                const [r, g, b] = pixel;
                rMin = Math.min(rMin, r);
                rMax = Math.max(rMax, r);
                gMin = Math.min(gMin, g);
                gMax = Math.max(gMax, g);
                bMin = Math.min(bMin, b);
                bMax = Math.max(bMax, b);
            });

            const rRange = rMax - rMin;
            const gRange = gMax - gMin;
            const bRange = bMax - bMin;

            // Sort by the channel with the greatest range
            let sortChannel = 0; // 0 = R, 1 = G, 2 = B
            if (gRange > rRange && gRange > bRange) {
                sortChannel = 1;
            } else if (bRange > rRange) {
                sortChannel = 2;
            }

            bucket.sort((a, b) => a[sortChannel] - b[sortChannel]);

            // Split at median
            const median = Math.floor(bucket.length / 2);
            buckets.push(bucket.slice(0, median));
            buckets.push(bucket.slice(median));
        }

        // Calculate average color for each bucket
        buckets.forEach(bucket => {
            if (bucket.length === 0) return;

            let rSum = 0, gSum = 0, bSum = 0;
            bucket.forEach(pixel => {
                rSum += pixel[0];
                gSum += pixel[1];
                bSum += pixel[2];
            });

            finalColors.push([
                Math.round(rSum / bucket.length),
                Math.round(gSum / bucket.length),
                Math.round(bSum / bucket.length)
            ]);
        });

        // If we don't have enough colors, fill with additional colors from the image
        if (finalColors.length < colorCount) {
            const allPixels = [];
            for (let i = 0; i < pixels.length; i += 100) { // Sample every 100th pixel
                allPixels.push(pixels[i]);
            }
            
            // Use k-means clustering for remaining colors
            const remaining = colorCount - finalColors.length;
            for (let i = 0; i < remaining && allPixels.length > 0; i++) {
                const randomIndex = Math.floor(Math.random() * allPixels.length);
                finalColors.push(allPixels[randomIndex]);
            }
        }

        return finalColors.slice(0, colorCount);
    }

    // Extract dominant colors from image using canvas
    async function extractDominantColors(image, colorCount = 5) {
        return new Promise((resolve) => {
            const canvas = document.createElement("canvas");
            const ctx = canvas.getContext("2d");
            
            // Resize image for faster processing (max 200px on longest side)
            const maxSize = 200;
            let width = image.naturalWidth;
            let height = image.naturalHeight;
            
            if (width > height) {
                if (width > maxSize) {
                    height = (height / width) * maxSize;
                    width = maxSize;
                }
            } else {
                if (height > maxSize) {
                    width = (width / height) * maxSize;
                    height = maxSize;
                }
            }
            
            canvas.width = width;
            canvas.height = height;
            ctx.drawImage(image, 0, 0, width, height);
            
            const imageData = ctx.getImageData(0, 0, width, height);
            const pixels = imageData.data;
            const pixelArray = [];
            
            // Extract pixel colors (sample every 4th pixel for performance)
            for (let i = 0; i < pixels.length; i += 16) { // Every 4th pixel (RGBA = 4 bytes)
                const r = pixels[i];
                const g = pixels[i + 1];
                const b = pixels[i + 2];
                const a = pixels[i + 3];
                
                // Skip transparent pixels
                if (a > 128) {
                    pixelArray.push([r, g, b]);
                }
            }
            
            // Quantize colors
            const dominantColors = quantizeColors(pixelArray, colorCount);
            resolve(dominantColors);
        });
    }

    // Handle file upload
    imageUpload.addEventListener("change", async (event) => {
        console.log("File selected");
        const file = event.target.files[0];
        if (!file || !file.type.startsWith("image/")) {
            console.log("Invalid file type");
            return;
        }

        // Show loading state
        colorBar.innerHTML = "<div style='padding: 16px; text-align: center;'>Processing image...</div>";

        const reader = new FileReader();
        reader.onload = async (e) => {
            const img = new Image();
            
            // ColorThief needs the image to be in the DOM or have crossOrigin set
            // We'll add it temporarily and hide it
            img.style.display = "none";
            img.style.position = "absolute";
            img.style.visibility = "hidden";
            document.body.appendChild(img);
            
            img.onload = async () => {
                try {
                    console.log("Image loaded, extracting colors...");
                    console.log("Image dimensions:", img.naturalWidth, "x", img.naturalHeight);
                    
                    // Store image for preview
                    currentImageFile = file;
                    // Create a copy of the image for preview (don't remove from DOM yet)
                    const previewImg = new Image();
                    previewImg.src = e.target.result;
                    await new Promise((resolve) => {
                        previewImg.onload = resolve;
                    });
                    currentImageElement = previewImg;
                    
                    // Extract dominant colors using our custom algorithm
                    const palette = await extractDominantColors(img, 5);
                    console.log("Palette extracted:", palette);
                    
                    if (!palette || palette.length === 0) {
                        throw new Error("Failed to extract palette");
                    }
                    
                    // Calculate color percentages
                    const percentages = await calculateColorPercentages(img, palette);
                    console.log("Percentages calculated:", percentages);
                    
                    // Remove temporary image from DOM
                    document.body.removeChild(img);
                    
                    // Clear previous color bar
                    colorBar.innerHTML = "";
                    
                    // Display colors in the color bar
                    palette.forEach((color, index) => {
                        const [r, g, b] = color;
                        const percentage = percentages[index];
                        const hexColor = rgbToHex(r, g, b);
                        const textColor = isLightColor(r, g, b) ? "#000000" : "#FFFFFF";
                        
                        const segment = document.createElement("div");
                        segment.className = "color-segment";
                        segment.style.backgroundColor = hexColor;
                        segment.style.color = textColor;
                        segment.style.width = `${percentage}%`;
                        segment.style.minWidth = percentage > 0 ? "40px" : "0";
                        segment.textContent = `${percentage.toFixed(1)}%`;
                        segment.title = `RGB(${r}, ${g}, ${b}) - ${hexColor}`;
                        
                        colorBar.appendChild(segment);
                    });
                    
                    // Update preview with current effects
                    await updatePreview();
                } catch (error) {
                    console.error("Error extracting colors:", error);
                    // Remove temporary image if still in DOM
                    if (img.parentNode) {
                        document.body.removeChild(img);
                    }
                    colorBar.innerHTML = `<div style='padding: 16px; color: red;'>Error: ${error.message}. Please try another image.</div>`;
                }
            };
            
            img.onerror = (error) => {
                console.error("Image load error:", error);
                if (img.parentNode) {
                    document.body.removeChild(img);
                }
                colorBar.innerHTML = "<div style='padding: 16px; color: red;'>Failed to load image. Please try another image.</div>";
            };
            
            img.src = e.target.result;
        };
        
        reader.onerror = (error) => {
            console.error("FileReader error:", error);
            colorBar.innerHTML = "<div style='padding: 16px; color: red;'>Failed to read file. Please try another image.</div>";
        };
        
        reader.readAsDataURL(file);
    });

    // Handle grayscale toggle button click
    grayscaleToggle.addEventListener("click", async () => {
        grayscaleEnabled = !grayscaleEnabled;
        if (grayscaleEnabled) {
            grayscaleToggle.textContent = "Disable Grayscale";
            grayscaleToggle.classList.add("enabled");
        } else {
            grayscaleToggle.textContent = "Enable Grayscale";
            grayscaleToggle.classList.remove("enabled");
        }
        // Update preview when toggle changes
        if (currentImageElement) {
            await updatePreview();
        }
    });

    // Handle glitch toggle button click
    glitchToggle.addEventListener("click", async () => {
        glitchEnabled = !glitchEnabled;
        if (glitchEnabled) {
            glitchToggle.textContent = "Disable Horror Glitch";
            glitchToggle.classList.add("enabled");
            // Disable horror effects if glitch is enabled (they're mutually exclusive)
            if (horrorEffectsEnabled) {
                horrorEffectsEnabled = false;
                horrorEffectsToggle.textContent = "Enable Advanced Horror Effects";
                horrorEffectsToggle.classList.remove("enabled");
            }
        } else {
            glitchToggle.textContent = "Enable Horror Glitch";
            glitchToggle.classList.remove("enabled");
        }
        // Update preview when toggle changes
        if (currentImageElement) {
            await updatePreview();
        }
    });

    // Handle horror effects toggle button click
    horrorEffectsToggle.addEventListener("click", async () => {
        horrorEffectsEnabled = !horrorEffectsEnabled;
        if (horrorEffectsEnabled) {
            horrorEffectsToggle.textContent = "Disable Advanced Horror Effects";
            horrorEffectsToggle.classList.add("enabled");
            // Disable other effects since horror effects include grayscale
            if (glitchEnabled) {
                glitchEnabled = false;
                glitchToggle.textContent = "Enable Horror Glitch";
                glitchToggle.classList.remove("enabled");
            }
            if (grayscaleEnabled) {
                grayscaleEnabled = false;
                grayscaleToggle.textContent = "Enable Grayscale";
                grayscaleToggle.classList.remove("enabled");
            }
        } else {
            horrorEffectsToggle.textContent = "Enable Advanced Horror Effects";
            horrorEffectsToggle.classList.remove("enabled");
        }
        // Update preview when toggle changes
        if (currentImageElement) {
            await updatePreview();
        }
    });

    // Handle import button click
    importButton.addEventListener("click", async () => {
        try {
            // Check if a file was selected
            if (!imageUpload.files || imageUpload.files.length === 0) {
                alert("Please select an image file first.");
                return;
            }

            const file = imageUpload.files[0];
            
            // Validate file type
            if (!file.type.startsWith("image/")) {
                alert("Please select a valid image file.");
                return;
            }

            let blob;
            
            // Apply effects if enabled (horror effects take priority)
            if (horrorEffectsEnabled || grayscaleEnabled || glitchEnabled) {
                // Show loading state
                let loadingText = "Processing image...";
                if (horrorEffectsEnabled) {
                    loadingText = "Applying advanced horror effects...";
                } else if (grayscaleEnabled && glitchEnabled) {
                    loadingText = "Applying grayscale & glitch...";
                } else if (grayscaleEnabled) {
                    loadingText = "Converting to grayscale...";
                } else if (glitchEnabled) {
                    loadingText = "Applying horror glitch...";
                }
                importButton.textContent = loadingText;
                importButton.disabled = true;

                // Load image to memory for conversion
                const img = new Image();
                const objectUrl = URL.createObjectURL(file);

                blob = await new Promise((resolve, reject) => {
                    img.onload = async () => {
                        try {
                            // Apply advanced horror effects if enabled (includes all effects)
                            if (horrorEffectsEnabled) {
                                const horrorBlob = await applyAdvancedHorrorEffects(img);
                                resolve(horrorBlob);
                            } else {
                                let processedImg = img;
                                
                                // Apply grayscale first if enabled
                                if (grayscaleEnabled) {
                                    const grayscaleBlob = await convertToGrayscale(processedImg);
                                    const grayscaleImg = new Image();
                                    const grayscaleUrl = URL.createObjectURL(grayscaleBlob);
                                    processedImg = await new Promise((resolveImg, rejectImg) => {
                                        grayscaleImg.onload = () => {
                                            URL.revokeObjectURL(grayscaleUrl);
                                            resolveImg(grayscaleImg);
                                        };
                                        grayscaleImg.onerror = () => {
                                            URL.revokeObjectURL(grayscaleUrl);
                                            rejectImg(new Error("Failed to load grayscale image"));
                                        };
                                        grayscaleImg.src = grayscaleUrl;
                                    });
                                }
                                
                                // Apply glitch effect if enabled
                                if (glitchEnabled) {
                                    const glitchBlob = await applyHorrorGlitchEffect(processedImg);
                                    resolve(glitchBlob);
                                } else {
                                    // Convert processed image back to blob
                                    const tempCanvas = document.createElement("canvas");
                                    const tempCtx = tempCanvas.getContext("2d");
                                    tempCanvas.width = processedImg.naturalWidth;
                                    tempCanvas.height = processedImg.naturalHeight;
                                    tempCtx.drawImage(processedImg, 0, 0);
                                    tempCanvas.toBlob((b) => resolve(b), "image/png");
                                }
                            }
                        } catch (err) {
                            reject(err);
                        } finally {
                            URL.revokeObjectURL(objectUrl);
                        }
                    };

                    img.onerror = () => {
                        URL.revokeObjectURL(objectUrl);
                        reject(new Error("Failed to load image"));
                    };

                    img.src = objectUrl;
                });

                importButton.textContent = "Import img to page";
                importButton.disabled = false;
            } else {
                // Use original file without any conversion
                blob = new Blob([file], { type: file.type });
            }
            
            // Add image to the document using Adobe Express SDK
            await addOnUISdk.app.document.addImage(blob);
            
            console.log("Image successfully imported to the document.");
        } catch (error) {
            console.error("Error importing image:", error);
            alert(`Failed to import image: ${error.message || "Unknown error"}`);
            importButton.textContent = "Import img to page";
            importButton.disabled = false;
        }
    });

    // Handle analyze signal button click
    analyzeSignalButton.addEventListener("click", async () => {
        try {
            await analyzeSignal();
        } catch (error) {
            console.error("Error in analyze signal button handler:", error);
            alert(`Error analyzing signal: ${error.message}`);
            analyzeSignalButton.disabled = false;
            analyzeSignalButton.textContent = "Analyze Signal";
        }
    });
});
